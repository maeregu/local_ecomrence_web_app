import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler, sendCreated } from '../utils/http.js';

const router = Router();

router.get('/products/:productId/reviews', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT r.*, u.name AS author FROM reviews r JOIN users u ON u.id = r.user_id
     WHERE r.product_id = $1 ORDER BY r.created_at DESC`,
    [req.params.productId]
  );
  res.json({ data: rows });
}));

router.post('/products/:productId/reviews', authenticate, authorize('customer'), validate(z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(600).optional()
})), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `INSERT INTO reviews (product_id, user_id, rating, comment) VALUES ($1, $2, $3, $4)
     ON CONFLICT (product_id, user_id) DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment
     RETURNING *`,
    [req.params.productId, req.user.id, req.body.rating, req.body.comment]
  );
  sendCreated(res, rows[0]);
}));

export default router;
