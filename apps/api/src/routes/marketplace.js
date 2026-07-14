import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { authenticate, authorize, optionalAuth } from '../middleware/auth.js';
import { upload, reviewUpload, toStoredAsset } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler, HttpError } from '../utils/http.js';
import * as marketplace from '../services/marketplaceService.js';
import { resolveCheckoutPromotions } from '../services/promotionEngine.js';

const router = Router();

const searchLimiter = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false });
const messageLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false });

router.get('/search/autocomplete', searchLimiter, asyncHandler(async (req, res) => {
  res.json({ data: await marketplace.searchAutocomplete(req.query.q, { limit: Number(req.query.limit) || 8 }) });
}));

router.get('/search/trending', asyncHandler(async (_req, res) => {
  res.json({ data: await marketplace.getTrendingSearches() });
}));

router.get('/search/popular', asyncHandler(async (req, res) => {
  res.json({ data: await marketplace.getPopularProducts({ location: req.query.location }) });
}));

router.get('/recommendations', optionalAuth, asyncHandler(async (req, res) => {
  const result = await marketplace.getRecommendations({
    productId: req.query.productId,
    category: req.query.category,
    location: req.query.location,
    userId: req.user?.id,
    type: req.query.type
  });
  res.json({ data: result.items, strategy: result.strategy });
}));

router.get('/collections', asyncHandler(async (_req, res) => {
  res.json({ data: await marketplace.getCollections() });
}));

router.get('/collections/:slug', asyncHandler(async (req, res) => {
  const result = await marketplace.getCollectionBySlug(req.params.slug, req.query);
  res.json({ data: result.items, collection: result.collection, meta: result.meta });
}));

router.get('/promotions', asyncHandler(async (_req, res) => {
  res.json({ data: await marketplace.getActivePromotions() });
}));

router.post('/promotions/validate', optionalAuth, validate(z.object({
  code: z.string().min(1),
  cartTotalEtb: z.number().nonnegative(),
  deliveryFeeEtb: z.number().nonnegative().optional(),
  categoryIds: z.array(z.string().uuid()).optional(),
  vendorSubtotals: z.array(z.object({ vendorId: z.string().uuid(), subtotalEtb: z.number().nonnegative() })).optional()
})), asyncHandler(async (req, res) => {
  res.json({
    data: await marketplace.validatePromotion(req.body.code, {
      customerId: req.user?.id,
      cartTotalEtb: req.body.cartTotalEtb,
      deliveryFeeEtb: req.body.deliveryFeeEtb || 0,
      categoryIds: req.body.categoryIds || [],
      vendorSubtotals: req.body.vendorSubtotals || []
    })
  });
}));

router.post('/promotions/resolve', optionalAuth, validate(z.object({
  codes: z.array(z.string().min(1)).min(1).max(5),
  subtotalEtb: z.number().nonnegative(),
  deliveryFeeEtb: z.number().nonnegative(),
  categoryIds: z.array(z.string().uuid()).optional(),
  vendorSubtotals: z.array(z.object({ vendorId: z.string().uuid(), subtotalEtb: z.number().nonnegative() })).optional()
})), asyncHandler(async (req, res) => {
  res.json({
    data: await resolveCheckoutPromotions({
      codes: req.body.codes,
      customerId: req.user?.id,
      subtotalEtb: req.body.subtotalEtb,
      deliveryFeeEtb: req.body.deliveryFeeEtb,
      categoryIds: req.body.categoryIds || [],
      vendorSubtotals: req.body.vendorSubtotals || []
    })
  });
}));

router.get('/products/:productId/reviews', asyncHandler(async (req, res) => {
  const result = await marketplace.getProductReviews(req.params.productId, req.query);
  res.json({ data: result.items, meta: { ...result.meta, averageRating: result.averageRating, breakdown: result.breakdown } });
}));

router.post('/products/:productId/reviews', authenticate, authorize('customer'), validate(z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(1000).optional(),
  mediaUrls: z.array(z.string().url()).max(5).optional()
})), asyncHandler(async (req, res) => {
  const result = await marketplace.createReview(req.user.id, req.params.productId, req.body);
  res.status(201).json({ data: result });
}));

router.post('/reviews/:id/helpful', authenticate, asyncHandler(async (req, res) => {
  await marketplace.voteReviewHelpful(req.user.id, req.params.id);
  res.json({ data: { ok: true } });
}));

router.post('/reviews/:id/report', authenticate, validate(z.object({ reason: z.string().max(500).optional() })), asyncHandler(async (req, res) => {
  await marketplace.reportReview(req.user.id, req.params.id, req.body.reason);
  res.json({ data: { ok: true } });
}));

router.post('/reviews/media', authenticate, authorize('customer'), reviewUpload.array('media', 5), asyncHandler(async (req, res) => {
  const urls = await Promise.all((req.files || []).map(async (f) => ({
    url: await toStoredAsset(f),
    type: f.mimetype.startsWith('video/') ? 'video' : 'photo'
  })));
  res.json({ data: urls });
}));

router.get('/wishlist/collections', authenticate, authorize('customer'), asyncHandler(async (req, res) => {
  res.json({ data: await marketplace.getWishlistCollections(req.user.id) });
}));

router.post('/wishlist/collections/items', authenticate, authorize('customer'), validate(z.object({
  collectionId: z.string().uuid().optional(),
  productId: z.string().uuid(),
  priceAlertEtb: z.number().nonnegative().optional(),
  backInStockAlert: z.boolean().optional()
})), asyncHandler(async (req, res) => {
  res.json({ data: await marketplace.addToWishlistCollection(req.user.id, req.body) });
}));

router.post('/wishlist/collections/:id/share', authenticate, authorize('customer'), asyncHandler(async (req, res) => {
  res.json({ data: await marketplace.shareWishlistCollection(req.user.id, req.params.id) });
}));

router.post('/wishlist/collections', authenticate, authorize('customer'), validate(z.object({
  name: z.string().min(1).max(80),
  isPublic: z.boolean().optional()
})), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await marketplace.createWishlistCollection(req.user.id, req.body) });
}));

router.patch('/wishlist/collections/:id', authenticate, authorize('customer'), validate(z.object({
  name: z.string().min(1).max(80).optional(),
  isPublic: z.boolean().optional()
})), asyncHandler(async (req, res) => {
  res.json({ data: await marketplace.renameWishlistCollection(req.user.id, req.params.id, req.body) });
}));

router.delete('/wishlist/collections/:id', authenticate, authorize('customer'), asyncHandler(async (req, res) => {
  res.json({ data: await marketplace.deleteWishlistCollection(req.user.id, req.params.id) });
}));

router.get('/wishlist/collections/:id/items', authenticate, authorize('customer'), asyncHandler(async (req, res) => {
  res.json({ data: await marketplace.getWishlistCollectionItems(req.user.id, req.params.id) });
}));

router.post('/wishlist/collections/move', authenticate, authorize('customer'), validate(z.object({
  productId: z.string().uuid(),
  fromCollectionId: z.string().uuid(),
  toCollectionId: z.string().uuid()
})), asyncHandler(async (req, res) => {
  res.json({ data: await marketplace.moveWishlistItem(req.user.id, req.body) });
}));

router.delete('/wishlist/collections/:id/items/:productId', authenticate, authorize('customer'), asyncHandler(async (req, res) => {
  res.json({ data: await marketplace.removeWishlistCollectionItem(req.user.id, req.params.id, req.params.productId) });
}));

router.get('/wishlist/shared/:token', asyncHandler(async (req, res) => {
  const result = await marketplace.getSharedWishlist(req.params.token);
  res.json({ data: result.items, collection: result.collection });
}));

router.get('/wishlist/analytics', authenticate, authorize('customer'), asyncHandler(async (req, res) => {
  res.json({ data: await marketplace.getWishlistAnalytics(req.user.id) });
}));

router.post('/wishlist/alerts/process', authenticate, authorize('admin'), asyncHandler(async (_req, res) => {
  res.json({ data: await marketplace.processWishlistAlerts() });
}));

router.get('/loyalty', authenticate, authorize('customer'), asyncHandler(async (req, res) => {
  res.json({ data: await marketplace.getLoyaltyAccount(req.user.id) });
}));

router.get('/referrals/code', authenticate, authorize('customer'), asyncHandler(async (req, res) => {
  res.json({ data: await marketplace.getOrCreateReferralCode(req.user.id) });
}));

router.post('/referrals/apply', authenticate, authorize('customer'), validate(z.object({ code: z.string().min(3) })), asyncHandler(async (req, res) => {
  res.json({ data: await marketplace.applyReferralCode(req.user.id, req.body.code) });
}));

router.get('/conversations', authenticate, asyncHandler(async (req, res) => {
  res.json({ data: await marketplace.getConversations(req.user.id, req.user.role) });
}));

router.post('/conversations', authenticate, validate(z.object({
  orderId: z.string().uuid().optional(),
  vendorId: z.string().uuid().optional(),
  subject: z.string().optional()
})), asyncHandler(async (req, res) => {
  res.status(201).json({
    data: await marketplace.getOrCreateConversation(req.user.id, req.user.role, req.body)
  });
}));

router.get('/conversations/:id/messages', authenticate, asyncHandler(async (req, res) => {
  const result = await marketplace.getConversationMessages(req.user.id, req.params.id);
  res.json({ data: result.messages, conversation: result.conversation });
}));

router.post('/conversations/:id/messages', authenticate, messageLimiter, upload.single('attachment'), asyncHandler(async (req, res) => {
  const body = String(req.body?.body || '').trim();
  if (!body || body.length > 2000) throw new HttpError(422, 'Message body is required (max 2000 chars)');
  const attachmentUrl = req.file ? await toStoredAsset(req.file) : null;
  res.status(201).json({
    data: await marketplace.sendMessage(req.user.id, req.params.id, { body, attachmentUrl })
  });
}));

router.post('/messages/:id/flag', authenticate, validate(z.object({ reason: z.string().max(500).optional() })), asyncHandler(async (req, res) => {
  res.json({ data: await marketplace.flagMessage(req.user.id, req.params.id, req.body.reason) });
}));

router.post('/messages/:id/moderate', authenticate, authorize('admin'), validate(z.object({ hidden: z.boolean() })), asyncHandler(async (req, res) => {
  res.json({ data: await marketplace.moderateMessage(req.user.id, req.params.id, req.body) });
}));

router.post('/events', optionalAuth, validate(z.object({
  eventType: z.string().min(1),
  sessionId: z.string().optional(),
  payload: z.record(z.unknown()).optional()
})), asyncHandler(async (req, res) => {
  await marketplace.trackMarketplaceEvent({
    eventType: req.body.eventType,
    userId: req.user?.id,
    sessionId: req.body.sessionId,
    payload: req.body.payload
  });
  res.json({ data: { ok: true } });
}));

export default router;
