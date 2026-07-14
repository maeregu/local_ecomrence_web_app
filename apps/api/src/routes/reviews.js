import { Router } from 'express';
import { z } from 'zod';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/http.js';
import * as marketplace from '../services/marketplaceService.js';

const router = Router();

router.get('/products/:productId/reviews', asyncHandler(async (req, res) => {
  const result = await marketplace.getProductReviews(req.params.productId, req.query);
  res.json({ data: result.items, meta: { averageRating: result.averageRating, breakdown: result.breakdown } });
}));

router.post('/products/:productId/reviews', authenticate, authorize('customer'), validate(z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(1000).optional(),
  mediaUrls: z.array(z.string().url()).max(5).optional()
})), asyncHandler(async (req, res) => {
  const result = await marketplace.createReview(req.user.id, req.params.productId, req.body);
  res.status(201).json({ data: result.items?.[0] || result });
}));

export default router;
