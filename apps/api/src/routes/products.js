import { Router } from 'express';
import slugify from 'slugify';
import { z } from 'zod';
import { query } from '../db/index.js';
import { authenticate, authorize, optionalAuth } from '../middleware/auth.js';
import { upload, toStoredAsset } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler, HttpError, sendCreated } from '../utils/http.js';
import * as marketplace from '../services/marketplaceService.js';

const router = Router();

const productSchema = z.object({
  name: z.string().min(2),
  description: z.string().optional().default(''),
  categoryId: z.string().uuid(),
  priceEtb: z.coerce.number().nonnegative(),
  stock: z.coerce.number().int().nonnegative(),
  location: z.string().default('Mekelle'),
  imageUrl: z.string().url().optional(),
  isFeatured: z.coerce.boolean().optional().default(false)
});

router.get('/', optionalAuth, validate(z.object({
  q: z.string().optional(),
  category: z.string().optional(),
  vendor: z.string().optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().nonnegative().optional(),
  location: z.string().optional(),
  featured: z.enum(['true', 'false']).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  inStock: z.enum(['true', 'false']).optional(),
  brand: z.string().optional(),
  sort: z.enum(['newest', 'best_selling', 'highest_rated', 'lowest_price', 'highest_price', 'most_reviewed']).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(60).default(24)
}), 'query'), asyncHandler(async (req, res) => {
  const queryParams = { ...req.query, userId: req.user?.id };
  if (queryParams.featured === 'true') {
    queryParams.sort = queryParams.sort || 'newest';
  }
  const result = await marketplace.searchProducts(queryParams);
  res.json({ data: result.items, meta: result.meta });
}));

router.get('/categories', asyncHandler(async (_req, res) => {
  const { rows } = await query('SELECT * FROM categories WHERE is_active IS NOT FALSE ORDER BY sort_order, name');
  res.json({ data: rows });
}));

router.get('/recommendations', optionalAuth, asyncHandler(async (req, res) => {
  const result = await marketplace.getRecommendations({
    productId: req.query.productId,
    category: req.query.category,
    location: req.query.location || 'Mekelle',
    userId: req.user?.id,
    type: req.query.type
  });
  res.json({ data: result.items, strategy: result.strategy });
}));

router.get('/:slug', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug, v.business_name, v.kebele, v.address, v.id AS vendor_id,
      coalesce(round(avg(r.rating)::numeric, 1), 0) AS rating,
      count(r.id) FILTER (WHERE r.is_hidden IS NOT TRUE)::int AS review_count
     FROM products p
     JOIN vendors v ON v.id = p.vendor_id
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN reviews r ON r.product_id = p.id
     WHERE p.slug = $1 AND p.is_active = true AND COALESCE(p.moderation_status, 'approved') = 'approved'
     GROUP BY p.id, c.name, c.slug, v.business_name, v.kebele, v.address, v.id`,
    [req.params.slug]
  );
  if (!rows[0]) throw new HttpError(404, 'Product not found');
  res.json({ data: rows[0] });
}));

router.post('/', authenticate, authorize('vendor', 'admin'), upload.single('image'), validate(productSchema), asyncHandler(async (req, res) => {
  const vendor = await getVendorForUser(req.user);
  const slug = `${slugify(req.body.name, { lower: true, strict: true })}-${Date.now()}`;
  const imageUrl = req.file ? await toStoredAsset(req.file) : req.body.imageUrl;
  const { rows } = await query(
    `INSERT INTO products (vendor_id, category_id, name, slug, description, price_etb, stock, location, image_url, is_featured)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
    [vendor.id, req.body.categoryId, req.body.name, slug, req.body.description, req.body.priceEtb, req.body.stock, req.body.location, imageUrl, req.body.isFeatured]
  );
  sendCreated(res, rows[0]);
}));

router.patch('/:id', authenticate, authorize('vendor', 'admin'), validate(productSchema.partial()), asyncHandler(async (req, res) => {
  const vendor = await getVendorForUser(req.user);
  const existing = await query('SELECT * FROM products WHERE id = $1', [req.params.id]);
  if (!existing.rows[0]) throw new HttpError(404, 'Product not found');
  if (req.user.role !== 'admin' && existing.rows[0].vendor_id !== vendor.id) throw new HttpError(403, 'Cannot edit another vendor product');
  const next = { ...existing.rows[0], ...req.body };
  const { rows } = await query(
    `UPDATE products SET name = $1, description = $2, category_id = $3, price_etb = $4, stock = $5, location = $6,
      image_url = $7, is_featured = $8, updated_at = now() WHERE id = $9 RETURNING *`,
    [next.name, next.description, next.categoryId || next.category_id, next.priceEtb || next.price_etb, next.stock, next.location, next.imageUrl || next.image_url, next.isFeatured ?? next.is_featured, req.params.id]
  );
  res.json({ data: rows[0] });
}));

router.delete('/:id', authenticate, authorize('vendor', 'admin'), asyncHandler(async (req, res) => {
  const vendor = await getVendorForUser(req.user);
  const existing = await query('SELECT * FROM products WHERE id = $1', [req.params.id]);
  if (!existing.rows[0]) throw new HttpError(404, 'Product not found');
  if (req.user.role !== 'admin' && existing.rows[0].vendor_id !== vendor.id) throw new HttpError(403, 'Cannot delete another vendor product');
  await query('UPDATE products SET is_active = false WHERE id = $1', [req.params.id]);
  res.status(204).send();
}));

async function getVendorForUser(user) {
  if (user.role === 'admin') {
    const { rows } = await query("SELECT * FROM vendors WHERE status = 'approved' LIMIT 1");
    if (!rows[0]) throw new HttpError(422, 'Create an approved vendor before adding products as admin');
    return rows[0];
  }
  const { rows } = await query("SELECT * FROM vendors WHERE user_id = $1 AND status = 'approved'", [user.id]);
  if (!rows[0]) throw new HttpError(403, 'Vendor account is not approved yet');
  return rows[0];
}

export default router;
