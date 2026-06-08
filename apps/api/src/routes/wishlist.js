import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/http.js';

const router = Router();
router.use(authenticate, authorize('customer'));

router.get('/', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT wi.id, p.* FROM wishlist_items wi JOIN products p ON p.id = wi.product_id
     WHERE wi.user_id = $1 ORDER BY wi.created_at DESC`,
    [req.user.id]
  );
  res.json({ data: rows });
}));

router.post('/', validate(z.object({ productId: z.string().uuid() })), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `INSERT INTO wishlist_items (user_id, product_id) VALUES ($1, $2)
     ON CONFLICT (user_id, product_id) DO NOTHING RETURNING *`,
    [req.user.id, req.body.productId]
  );
  res.status(201).json({ data: rows[0] || null });
}));

router.delete('/:productId', asyncHandler(async (req, res) => {
  await query('DELETE FROM wishlist_items WHERE user_id = $1 AND product_id = $2', [req.user.id, req.params.productId]);
  res.status(204).send();
}));

export default router;
