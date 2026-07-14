import { Router } from 'express';
import { z } from 'zod';
import { authenticate, authorize } from '../middleware/auth.js';
import { upload, toStoredAsset } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler, HttpError, sendCreated } from '../utils/http.js';
import * as vendorPortal from '../services/vendorPortalService.js';

const router = Router();
router.use(authenticate, authorize('vendor'));

async function resolveVendor(req, { requireApproved = true } = {}) {
  const vendor = await vendorPortal.getVendorByUserId(req.user.id);
  if (requireApproved && vendor.status !== 'approved') {
    throw new HttpError(403, 'Vendor account is not approved yet', {
      code: 'VENDOR_NOT_APPROVED',
      details: { status: vendor.status }
    });
  }
  return vendor;
}

router.get('/dashboard', asyncHandler(async (req, res) => {
  // Pending vendors may open the portal and see status; write routes still require approval.
  const vendor = await resolveVendor(req, { requireApproved: false });
  const data = await vendorPortal.getDashboard(vendor.id, req.user.id);
  res.json({ data: { ...data, storeStatus: vendor.status, businessName: vendor.business_name } });
}));

router.get('/store', asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req, { requireApproved: false });
  res.json({ data: await vendorPortal.getStore(vendor.id) });
}));

router.patch('/store', validate(z.object({
  businessName: z.string().min(2).optional(),
  description: z.string().optional(),
  kebele: z.string().optional(),
  address: z.string().optional(),
  logoUrl: z.string().url().optional(),
  bannerUrl: z.string().url().optional(),
  businessPhone: z.string().optional(),
  businessEmail: z.string().email().optional(),
  workingHours: z.record(z.string()).optional(),
  socialLinks: z.record(z.string()).optional(),
  registrationNumber: z.string().optional(),
  taxInfo: z.record(z.unknown()).optional()
})), asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  res.json({ data: await vendorPortal.updateStore(vendor.id, req.body) });
}));

router.post('/store/logo', upload.single('logo'), asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  if (!req.file) throw new HttpError(422, 'Logo image is required');
  const logoUrl = await toStoredAsset(req.file);
  res.json({ data: await vendorPortal.updateStore(vendor.id, { logoUrl }) });
}));

router.get('/products', validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().optional(),
  includeInactive: z.coerce.boolean().optional()
}), 'query'), asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  const result = await vendorPortal.getProducts(vendor.id, req.query);
  res.json({ data: result.items, meta: result.meta });
}));

router.get('/products/:id', asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  res.json({ data: await vendorPortal.getProduct(vendor.id, req.params.id) });
}));

router.post('/products', upload.array('images', 8), validate(z.object({
  name: z.string().min(2),
  description: z.string().optional(),
  categoryId: z.string().uuid(),
  priceEtb: z.coerce.number().positive(),
  discountPriceEtb: z.coerce.number().nonnegative().optional(),
  comparePriceEtb: z.coerce.number().nonnegative().optional(),
  stock: z.coerce.number().int().nonnegative().default(0),
  location: z.string().default('Mekelle'),
  isFeatured: z.coerce.boolean().optional(),
  sku: z.string().optional(),
  barcode: z.string().optional(),
  weightKg: z.coerce.number().nonnegative().optional(),
  tags: z.array(z.string()).optional(),
  seoSlug: z.string().optional(),
  lowStockThreshold: z.coerce.number().int().nonnegative().optional()
})), asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  const imageUrls = await Promise.all((req.files || []).map((f) => toStoredAsset(f)));
  const product = await vendorPortal.createProduct(vendor.id, req.user.id, req.body, imageUrls);
  sendCreated(res, product);
}));

router.patch('/products/:id', validate(z.object({
  name: z.string().min(2).optional(),
  description: z.string().optional(),
  categoryId: z.string().uuid().optional(),
  priceEtb: z.coerce.number().positive().optional(),
  discountPriceEtb: z.coerce.number().nonnegative().optional(),
  comparePriceEtb: z.coerce.number().nonnegative().optional(),
  stock: z.coerce.number().int().nonnegative().optional(),
  location: z.string().optional(),
  imageUrl: z.string().optional(),
  isFeatured: z.coerce.boolean().optional(),
  isActive: z.coerce.boolean().optional(),
  sku: z.string().optional(),
  barcode: z.string().optional(),
  weightKg: z.coerce.number().nonnegative().optional(),
  tags: z.array(z.string()).optional(),
  seoSlug: z.string().optional(),
  lowStockThreshold: z.coerce.number().int().nonnegative().optional()
})), asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  res.json({ data: await vendorPortal.updateProduct(vendor.id, req.user.id, req.params.id, req.body) });
}));

router.delete('/products/:id', asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  await vendorPortal.deleteProduct(vendor.id, req.params.id);
  res.status(204).send();
}));

router.post('/products/:id/restore', asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  res.json({ data: await vendorPortal.restoreProduct(vendor.id, req.params.id) });
}));

router.get('/orders', validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled']).optional(),
  q: z.string().optional()
}), 'query'), asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  const result = await vendorPortal.getOrders(vendor.id, req.query);
  res.json({ data: result.items, meta: result.meta });
}));

router.get('/orders/:id', asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  res.json({ data: await vendorPortal.getOrder(vendor.id, req.params.id) });
}));

router.patch('/orders/:id/status', validate(z.object({
  status: z.enum(['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled']),
  reason: z.string().optional(),
  shipmentNote: z.string().optional()
})), asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  res.json({
    data: await vendorPortal.updateOrderStatus(vendor.id, req.user.id, req.params.id, req.body.status, {
      reason: req.body.reason,
      shipmentNote: req.body.shipmentNote
    })
  });
}));

router.get('/inventory', validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  lowStockOnly: z.coerce.boolean().optional()
}), 'query'), asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  const result = await vendorPortal.getInventory(vendor.id, req.query);
  res.json({ data: result.items, meta: result.meta });
}));

router.patch('/inventory', validate(z.object({
  updates: z.array(z.object({
    productId: z.string().uuid(),
    stock: z.number().int().nonnegative(),
    lowStockThreshold: z.number().int().nonnegative().optional(),
    reason: z.string().optional()
  })).min(1)
})), asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  res.json({ data: await vendorPortal.updateInventory(vendor.id, req.user.id, req.body.updates) });
}));

router.get('/inventory/:productId/history', asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  res.json({ data: await vendorPortal.getInventoryHistory(vendor.id, req.params.productId) });
}));

router.get('/delivery-zones', asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  res.json({ data: await vendorPortal.getDeliveryZones(vendor.id) });
}));

router.put('/delivery-zones', validate(z.object({
  zones: z.array(z.object({
    id: z.string().uuid().optional(),
    name: z.string().min(2),
    city: z.string().optional(),
    subCity: z.string().optional(),
    kebele: z.string().optional(),
    feeEtb: z.number().nonnegative().optional(),
    minOrderEtb: z.number().nonnegative().optional(),
    estimatedMinutes: z.number().int().positive().optional(),
    isActive: z.boolean().optional()
  }))
})), asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  res.json({ data: await vendorPortal.updateDeliveryZones(vendor.id, req.body.zones) });
}));

router.delete('/delivery-zones/:id', asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  await vendorPortal.deleteDeliveryZone(vendor.id, req.params.id);
  res.status(204).send();
}));

router.get('/coupons', asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  res.json({ data: await vendorPortal.getCoupons(vendor.id) });
}));

router.post('/coupons', validate(z.object({
  code: z.string().min(3).max(20),
  discountType: z.enum(['percentage', 'fixed']),
  discountValue: z.number().positive(),
  minPurchaseEtb: z.number().nonnegative().optional(),
  maxDiscountEtb: z.number().nonnegative().optional(),
  usageLimit: z.number().int().positive().optional(),
  perCustomerLimit: z.number().int().positive().optional(),
  expiresAt: z.string().datetime().optional(),
  isActive: z.boolean().optional()
})), asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  sendCreated(res, await vendorPortal.createCoupon(vendor.id, req.body));
}));

router.patch('/coupons/:id', validate(z.object({
  discountType: z.enum(['percentage', 'fixed']).optional(),
  discountValue: z.number().positive().optional(),
  minPurchaseEtb: z.number().nonnegative().optional(),
  maxDiscountEtb: z.number().nonnegative().optional(),
  usageLimit: z.number().int().positive().optional(),
  perCustomerLimit: z.number().int().positive().optional(),
  expiresAt: z.string().datetime().optional(),
  isActive: z.boolean().optional()
})), asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  res.json({ data: await vendorPortal.updateCoupon(vendor.id, req.params.id, req.body) });
}));

router.delete('/coupons/:id', asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  await vendorPortal.deleteCoupon(vendor.id, req.params.id);
  res.status(204).send();
}));

router.post('/coupons/validate', validate(z.object({
  code: z.string().min(3),
  customerId: z.string().uuid().optional(),
  orderTotalEtb: z.number().nonnegative().optional()
})), asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  res.json({ data: await vendorPortal.validateCoupon(vendor.id, req.body.code, req.body) });
}));

router.get('/reviews', validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  sort: z.enum(['newest', 'oldest', 'rating']).default('newest')
}), 'query'), asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  const result = await vendorPortal.getReviews(vendor.id, req.query);
  res.json({ data: result.items, meta: { ...result.meta, averageRating: result.averageRating, breakdown: result.breakdown } });
}));

router.post('/reviews/:id/reply', validate(z.object({ reply: z.string().min(1).max(1000) })), asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  res.json({ data: await vendorPortal.replyReview(vendor.id, req.params.id, req.body.reply) });
}));

router.post('/reviews/:id/report', asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  await vendorPortal.reportReview(vendor.id, req.params.id);
  res.json({ data: { ok: true } });
}));

router.get('/analytics', validate(z.object({
  period: z.enum(['today', 'week', 'month', 'quarter', 'year']).default('month'),
  from: z.string().optional(),
  to: z.string().optional()
}), 'query'), asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  res.json({ data: await vendorPortal.getAnalytics(vendor.id, req.query) });
}));

router.get('/customers', asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  res.json({ data: await vendorPortal.getCustomers(vendor.id) });
}));

router.put('/customers/:customerId/note', validate(z.object({ note: z.string().max(500) })), asyncHandler(async (req, res) => {
  const vendor = await resolveVendor(req);
  res.json({ data: await vendorPortal.upsertCustomerNote(vendor.id, req.params.customerId, req.body.note) });
}));

router.get('/notifications', validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  category: z.enum(['orders', 'security', 'promotions', 'wishlist', 'messages', 'system', 'marketing']).optional(),
  q: z.string().max(120).optional(),
  archived: z.coerce.boolean().optional(),
  unreadOnly: z.coerce.boolean().optional()
}), 'query'), asyncHandler(async (req, res) => {
  await resolveVendor(req);
  const result = await vendorPortal.getNotifications(req.user.id, req.query);
  res.json({ data: result.items, meta: { ...result.meta, unreadCount: result.unreadCount } });
}));

router.patch('/notifications/:id/read', asyncHandler(async (req, res) => {
  await resolveVendor(req);
  res.json({ data: await vendorPortal.markNotificationRead(req.user.id, req.params.id) });
}));

router.post('/notifications/read-all', asyncHandler(async (req, res) => {
  await resolveVendor(req);
  await vendorPortal.markAllNotificationsRead(req.user.id);
  res.json({ data: { ok: true } });
}));

router.get('/categories', asyncHandler(async (req, res) => {
  await resolveVendor(req);
  res.json({ data: await vendorPortal.getCategories() });
}));

export default router;
