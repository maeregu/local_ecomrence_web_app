import { Router } from 'express';
import slugify from 'slugify';
import { z } from 'zod';
import { query } from '../db/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler, HttpError, sendCreated } from '../utils/http.js';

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

router.get('/', asyncHandler(async (req, res) => {
  const { q, category, minPrice, maxPrice, location, featured } = req.query;
  const params = [];
  const where = ['p.is_active = true', "v.status = 'approved'"];

  if (q) {
    params.push(q);
    where.push(`to_tsvector('english', p.name || ' ' || coalesce(p.description, '')) @@ plainto_tsquery('english', $${params.length})`);
  }
  if (category) {
    params.push(category);
    where.push(`c.slug = $${params.length}`);
  }
  if (minPrice) {
    params.push(minPrice);
    where.push(`p.price_etb >= $${params.length}`);
  }
  if (maxPrice) {
    params.push(maxPrice);
    where.push(`p.price_etb <= $${params.length}`);
  }
  if (location) {
    params.push(`%${location}%`);
    where.push(`p.location ILIKE $${params.length}`);
  }
  if (featured === 'true') where.push('p.is_featured = true');

  const { rows } = await query(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug, v.business_name,
      coalesce(round(avg(r.rating)::numeric, 1), 0) AS rating,
      count(r.id)::int AS review_count
     FROM products p
     JOIN vendors v ON v.id = p.vendor_id
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN reviews r ON r.product_id = p.id
     WHERE ${where.join(' AND ')}
     GROUP BY p.id, c.name, c.slug, v.business_name
     ORDER BY p.is_featured DESC, p.created_at DESC
     LIMIT 60`,
    params
  );
  res.json({ data: rows });
}));

router.get('/categories', asyncHandler(async (_req, res) => {
  const { rows } = await query('SELECT * FROM categories ORDER BY name');
  res.json({ data: rows });
}));

router.get('/recommendations', asyncHandler(async (req, res) => {
  const { category, location = 'Mekelle' } = req.query;
  const params = [`%${location}%`];
  const categoryFilter = category ? 'AND c.slug = $2' : '';
  if (category) params.push(category);
  const { rows } = await query(
    `SELECT p.*, c.name AS category_name, v.business_name
     FROM products p
     JOIN vendors v ON v.id = p.vendor_id
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.is_active = true AND v.status = 'approved' AND p.location ILIKE $1 ${categoryFilter}
     ORDER BY p.is_featured DESC, p.stock DESC, p.created_at DESC
     LIMIT 8`,
    params
  );
  res.json({ data: rows, strategy: 'local_category_stock_weighted' });
}));

router.get('/:slug', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug, v.business_name, v.kebele, v.address,
      coalesce(round(avg(r.rating)::numeric, 1), 0) AS rating,
      count(r.id)::int AS review_count
     FROM products p
     JOIN vendors v ON v.id = p.vendor_id
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN reviews r ON r.product_id = p.id
     WHERE p.slug = $1 AND p.is_active = true
     GROUP BY p.id, c.name, c.slug, v.business_name, v.kebele, v.address`,
    [req.params.slug]
  );
  if (!rows[0]) throw new HttpError(404, 'Product not found');
  res.json({ data: rows[0] });
}));

router.post('/', authenticate, authorize('vendor', 'admin'), upload.single('image'), validate(productSchema), asyncHandler(async (req, res) => {
  const vendor = await getVendorForUser(req.user);
  const slug = `${slugify(req.body.name, { lower: true, strict: true })}-${Date.now()}`;
  const imageUrl = req.file ? `/uploads/${req.file.filename}` : req.body.imageUrl;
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
