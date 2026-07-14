import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler, HttpError } from '../utils/http.js';

const router = Router();
router.use(authenticate, authorize('customer'));

router.get('/', asyncHandler(async (req, res) => {
  const cart = await ensureCart(req.user.id);
  res.json({ data: await getCart(cart.id) });
}));

router.post('/items', validate(z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().positive().default(1)
})), asyncHandler(async (req, res) => {
  const product = await query('SELECT id, stock, name FROM products WHERE id = $1 AND is_active = true', [req.body.productId]);
  if (!product.rows[0]) throw new HttpError(404, 'Product not found');
  const cart = await ensureCart(req.user.id);
  const existing = await query(
    'SELECT quantity FROM cart_items WHERE cart_id = $1 AND product_id = $2',
    [cart.id, req.body.productId]
  );
  const currentQty = existing.rows[0]?.quantity ?? 0;
  const nextQty = currentQty + req.body.quantity;
  if (product.rows[0].stock < nextQty) {
    throw new HttpError(422, `${product.rows[0].name} has only ${product.rows[0].stock} left`);
  }
  await query(
    `INSERT INTO cart_items (cart_id, product_id, quantity) VALUES ($1, $2, $3)
     ON CONFLICT (cart_id, product_id) DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity`,
    [cart.id, req.body.productId, req.body.quantity]
  );
  res.json({ data: await getCart(cart.id) });
}));

router.patch('/items/:id', validate(z.object({ quantity: z.number().int().positive() })), asyncHandler(async (req, res) => {
  const cart = await ensureCart(req.user.id);
  const item = await query(
    `SELECT ci.id, p.stock, p.name
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     WHERE ci.id = $1 AND ci.cart_id = $2`,
    [req.params.id, cart.id]
  );
  if (!item.rows[0]) throw new HttpError(404, 'Cart item not found');
  if (item.rows[0].stock < req.body.quantity) {
    throw new HttpError(422, `${item.rows[0].name} has only ${item.rows[0].stock} left`);
  }
  await query('UPDATE cart_items SET quantity = $1 WHERE id = $2 AND cart_id = $3', [req.body.quantity, req.params.id, cart.id]);
  res.json({ data: await getCart(cart.id) });
}));

router.delete('/items/:id', asyncHandler(async (req, res) => {
  const cart = await ensureCart(req.user.id);
  await query('DELETE FROM cart_items WHERE id = $1 AND cart_id = $2', [req.params.id, cart.id]);
  res.status(204).send();
}));

async function ensureCart(userId) {
  const { rows } = await query(
    `INSERT INTO carts (user_id) VALUES ($1)
     ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id
     RETURNING *`,
    [userId]
  );
  return rows[0];
}

async function getCart(cartId) {
  const { rows } = await query(
    `SELECT ci.id, ci.quantity, p.id AS product_id, p.name, p.slug, p.price_etb, p.stock, p.image_url, v.business_name
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     JOIN vendors v ON v.id = p.vendor_id
     WHERE ci.cart_id = $1
     ORDER BY ci.id`,
    [cartId]
  );
  const subtotal = rows.reduce((sum, item) => sum + Number(item.price_etb) * item.quantity, 0);
  return { items: rows, subtotalEtb: subtotal };
}

export default router;
