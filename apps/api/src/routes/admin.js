import { Router } from 'express';
import { z } from 'zod';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler, HttpError, sendCreated } from '../utils/http.js';
import * as adminPortal from '../services/adminPortalService.js';

const router = Router();
router.use(authenticate, authorize('admin'));

function clientIp(req) {
  return req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || null;
}

async function requirePerm(req, permission) {
  const profile = await adminPortal.assertPermission(req.user.id, permission);
  req.adminProfile = profile;
  return profile;
}

const perm = (permission) => asyncHandler(async (req, _res, next) => {
  await requirePerm(req, permission);
  next();
});

router.get('/dashboard', perm('dashboard'), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.getDashboard() });
}));

router.get('/health', perm('health:read'), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.getPlatformHealth() });
}));

router.get('/profile', asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.getAdminProfile(req.user.id) });
}));

// Users
router.get('/users', perm('users'), validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().optional(),
  role: z.enum(['admin', 'vendor', 'customer']).optional()
}), 'query'), asyncHandler(async (req, res) => {
  const result = await adminPortal.getUsers(req.query);
  res.json({ data: result.items, meta: result.meta });
}));

router.get('/users/:id', perm('users'), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.getUser(req.params.id) });
}));

router.post('/users/:id/suspend', perm('users'), validate(z.object({ reason: z.string().min(1) })), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.suspendUser(req.user.id, req.params.id, req.body.reason, clientIp(req)) });
}));

router.post('/users/:id/restore', perm('users'), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.restoreUser(req.user.id, req.params.id, clientIp(req)) });
}));

// Customers
router.get('/customers', perm('customers'), validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().optional()
}), 'query'), asyncHandler(async (req, res) => {
  const result = await adminPortal.getCustomers(req.query);
  res.json({ data: result.items, meta: result.meta });
}));

router.get('/customers/:id/activity', perm('customers'), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.getCustomerActivity(req.params.id) });
}));

router.put('/customers/:id/note', perm('customers'), validate(z.object({ note: z.string().max(1000) })), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.upsertInternalNote(req.user.id, 'customer', req.params.id, req.body.note) });
}));

// Vendors
router.get('/vendors', perm('vendors'), validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['pending', 'approved', 'rejected', 'suspended']).optional(),
  q: z.string().optional()
}), 'query'), asyncHandler(async (req, res) => {
  const result = await adminPortal.getVendors(req.query);
  res.json({ data: result.items, meta: result.meta });
}));

router.get('/vendors/:id', perm('vendors'), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.getVendor(req.params.id) });
}));

router.patch('/vendors/:id/status', perm('vendors'), validate(z.object({
  status: z.enum(['pending', 'approved', 'rejected', 'suspended']),
  reason: z.string().optional(),
  note: z.string().optional()
})), asyncHandler(async (req, res) => {
  res.json({
    data: await adminPortal.updateVendorStatus(req.user.id, req.params.id, req.body.status, {
      reason: req.body.reason,
      note: req.body.note,
      ip: clientIp(req)
    })
  });
}));

// Products
router.get('/products', perm('products'), validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().optional(),
  moderationStatus: z.enum(['pending', 'approved', 'hidden', 'rejected']).optional(),
  vendorId: z.string().uuid().optional()
}), 'query'), asyncHandler(async (req, res) => {
  const result = await adminPortal.getProducts(req.query);
  res.json({ data: result.items, meta: result.meta });
}));

router.post('/products/:id/moderate', perm('products'), validate(z.object({
  action: z.enum(['approve', 'hide', 'restore', 'feature', 'reject']),
  note: z.string().optional()
})), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.moderateProduct(req.user.id, req.params.id, req.body.action, { note: req.body.note, ip: clientIp(req) }) });
}));

router.post('/products/bulk-moderate', perm('products'), validate(z.object({
  productIds: z.array(z.string().uuid()).min(1),
  action: z.enum(['approve', 'hide', 'restore', 'feature', 'reject']),
  note: z.string().optional()
})), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.bulkModerateProducts(req.user.id, req.body.productIds, req.body.action, { note: req.body.note, ip: clientIp(req) }) });
}));

// Orders
router.get('/orders', perm('orders'), validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled']).optional(),
  q: z.string().optional(),
  vendorId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional()
}), 'query'), asyncHandler(async (req, res) => {
  const result = await adminPortal.getOrders(req.query);
  res.json({ data: result.items, meta: result.meta });
}));

router.get('/orders/:id', perm('orders'), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.getOrder(req.params.id) });
}));

// Categories
router.get('/categories', perm('categories'), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.getCategories() });
}));

router.post('/categories', perm('categories'), validate(z.object({
  name: z.string().min(2),
  slug: z.string().optional(),
  parentId: z.string().uuid().optional(),
  description: z.string().optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional()
})), asyncHandler(async (req, res) => {
  sendCreated(res, await adminPortal.createCategory(req.user.id, req.body, clientIp(req)));
}));

router.patch('/categories/:id', perm('categories'), validate(z.object({
  name: z.string().min(2).optional(),
  slug: z.string().optional(),
  parentId: z.string().uuid().nullable().optional(),
  description: z.string().optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional()
})), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.updateCategory(req.user.id, req.params.id, req.body, clientIp(req)) });
}));

router.delete('/categories/:id', perm('categories'), asyncHandler(async (req, res) => {
  await adminPortal.deleteCategory(req.user.id, req.params.id, clientIp(req));
  res.status(204).send();
}));

// Coupons
router.get('/coupons', perm('coupons'), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.getMarketplaceCoupons() });
}));

router.post('/coupons', perm('coupons'), validate(z.object({
  code: z.string().min(3),
  discountType: z.enum(['percentage', 'fixed']),
  discountValue: z.number().positive(),
  minPurchaseEtb: z.number().nonnegative().optional(),
  maxDiscountEtb: z.number().nonnegative().optional(),
  usageLimit: z.number().int().positive().optional(),
  perCustomerLimit: z.number().int().positive().optional(),
  vendorEligibility: z.enum(['all', 'approved_only', 'selected']).optional(),
  expiresAt: z.string().datetime().optional(),
  isActive: z.boolean().optional()
})), asyncHandler(async (req, res) => {
  sendCreated(res, await adminPortal.createMarketplaceCoupon(req.user.id, req.body, clientIp(req)));
}));

router.patch('/coupons/:id', perm('coupons'), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.updateMarketplaceCoupon(req.user.id, req.params.id, req.body, clientIp(req)) });
}));

router.get('/coupons/:id/usage', perm('coupons'), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.getCouponUsageReport(req.params.id) });
}));

// Reviews
router.get('/reviews', perm('reviews'), validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  reportedOnly: z.coerce.boolean().optional()
}), 'query'), asyncHandler(async (req, res) => {
  const result = await adminPortal.getReviews(req.query);
  res.json({ data: result.items, meta: result.meta });
}));

router.post('/reviews/:id/moderate', perm('reviews'), validate(z.object({
  action: z.enum(['delete', 'hide', 'restore'])
})), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.moderateReview(req.user.id, req.params.id, req.body.action, clientIp(req)) });
}));

// Support
router.get('/support/tickets', perm('support'), validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(['open', 'in_progress', 'waiting', 'resolved', 'closed']).optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional()
}), 'query'), asyncHandler(async (req, res) => {
  const result = await adminPortal.getSupportTickets(req.query);
  res.json({ data: result.items, meta: result.meta });
}));

router.get('/support/tickets/:id', perm('support'), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.getSupportTicket(req.params.id) });
}));

router.post('/support/tickets', perm('support'), validate(z.object({
  subject: z.string().min(3),
  description: z.string().min(1),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
  category: z.string().optional(),
  requesterId: z.string().uuid().optional(),
  requesterEmail: z.string().email().optional()
})), asyncHandler(async (req, res) => {
  sendCreated(res, await adminPortal.createSupportTicket(req.user.id, req.body, clientIp(req)));
}));

router.patch('/support/tickets/:id', perm('support'), validate(z.object({
  status: z.enum(['open', 'in_progress', 'waiting', 'resolved', 'closed']).optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
  assignedTo: z.string().uuid().nullable().optional(),
  message: z.string().optional(),
  isInternal: z.boolean().optional()
})), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.updateSupportTicket(req.user.id, req.params.id, req.body, clientIp(req)) });
}));

// Disputes
router.get('/disputes', perm('disputes'), validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(['open', 'investigating', 'resolved', 'closed', 'escalated']).optional(),
  type: z.enum(['customer', 'vendor', 'refund']).optional()
}), 'query'), asyncHandler(async (req, res) => {
  const result = await adminPortal.getDisputes(req.query);
  res.json({ data: result.items, meta: result.meta });
}));

router.get('/disputes/:id', perm('disputes'), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.getDispute(req.params.id) });
}));

router.post('/disputes', perm('disputes'), validate(z.object({
  type: z.enum(['customer', 'vendor', 'refund']),
  subject: z.string().min(3),
  description: z.string().min(1),
  orderId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional(),
  vendorId: z.string().uuid().optional()
})), asyncHandler(async (req, res) => {
  sendCreated(res, await adminPortal.createDispute(req.user.id, req.body, clientIp(req)));
}));

router.post('/disputes/:id/resolve', perm('disputes'), validate(z.object({
  resolution: z.string().min(1),
  refundAmountEtb: z.number().nonnegative().optional(),
  comment: z.string().optional()
})), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.resolveDispute(req.user.id, req.params.id, { ...req.body, ip: clientIp(req) }) });
}));

// Reports
router.get('/reports/:type', perm('reports'), validate(z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  format: z.enum(['json', 'csv']).default('json')
}), 'query'), asyncHandler(async (req, res) => {
  const report = await adminPortal.getReport(req.params.type, req.query);
  if (req.query.format === 'csv') {
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.type}-report.csv"`);
    return res.send(adminPortal.exportReportCsv(report));
  }
  res.json({ data: report });
}));

// Analytics
router.get('/analytics', perm('analytics'), validate(z.object({
  period: z.enum(['today', 'week', 'month', 'quarter', 'year']).default('month'),
  from: z.string().optional(),
  to: z.string().optional()
}), 'query'), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.getAnalytics(req.query) });
}));

// Payments
router.get('/payments', perm('payments'), validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.string().optional()
}), 'query'), asyncHandler(async (req, res) => {
  const result = await adminPortal.getPayments(req.query);
  res.json({ data: result.items, meta: result.meta });
}));

// Inventory & delivery zones
router.get('/inventory', perm('inventory'), validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  lowStockOnly: z.coerce.boolean().optional()
}), 'query'), asyncHandler(async (req, res) => {
  const result = await adminPortal.getInventoryOverview(req.query);
  res.json({ data: result.items, meta: result.meta });
}));

router.get('/delivery-zones', perm('delivery_zones'), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.getDeliveryZonesOverview() });
}));

// Settings
router.get('/settings', perm('settings'), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.getSettings() });
}));

router.patch('/settings', perm('settings'), validate(z.record(z.unknown())), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.updateSettings(req.user.id, req.body, clientIp(req)) });
}));

// Audit
router.get('/audit-logs', perm('audit:read'), validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  q: z.string().optional(),
  action: z.string().optional()
}), 'query'), asyncHandler(async (req, res) => {
  const result = await adminPortal.getAuditLogs(req.query);
  res.json({ data: result.items, meta: result.meta });
}));

// Notifications
router.get('/notifications', perm('notifications'), validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  category: z.enum(['orders', 'security', 'promotions', 'wishlist', 'messages', 'system', 'marketing']).optional(),
  q: z.string().max(120).optional(),
  archived: z.coerce.boolean().optional(),
  unreadOnly: z.coerce.boolean().optional()
}), 'query'), asyncHandler(async (req, res) => {
  const result = await adminPortal.getAdminNotifications(req.user.id, req.query);
  res.json({ data: result.items, meta: { ...result.meta, unreadCount: result.unreadCount } });
}));

router.post('/notifications/broadcast', perm('notifications'), validate(z.object({
  title: z.string().min(1),
  message: z.string().min(1),
  audience: z.enum(['all', 'vendors', 'customers', 'admins'])
})), asyncHandler(async (req, res) => {
  res.json({ data: await adminPortal.broadcastNotification(req.user.id, req.body, clientIp(req)) });
}));

export default router;
