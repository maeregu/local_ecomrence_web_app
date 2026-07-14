import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { upload, toStoredAsset } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler, HttpError, sendCreated } from '../utils/http.js';
import { publishDomainEvent, DomainEvents } from '../services/eventBus.js';
import {
  addAddress,
  clearRecentlyViewed,
  deleteAddress,
  formatAddressLine,
  getAddresses,
  getDashboard,
  getNotifications,
  getRecentlyViewed,
  getSecurityOverview,
  getSettings,
  markAllNotificationsRead,
  markNotificationRead,
  recordProductView,
  recordSecurityEvent,
  revokeOtherSessions,
  setDefaultAddress,
  updateAddress,
  updateSettings
} from '../services/customerDashboardService.js';

const router = Router();
router.use(authenticate, authorize('customer'));

const phoneSchema = z.string().regex(/^(\+251|0)[79]\d{8}$/, 'Enter a valid Ethiopian phone number');

const addressSchema = z.object({
  label: z.string().min(1).max(40).optional(),
  recipientName: z.string().min(2),
  phone: phoneSchema,
  region: z.string().min(2).optional(),
  city: z.string().min(2).optional(),
  subCity: z.string().optional(),
  kebele: z.string().min(2),
  street: z.string().min(2),
  landmark: z.string().optional(),
  postalCode: z.string().optional(),
  deliveryInstructions: z.string().max(500).optional(),
  isDefault: z.boolean().optional()
});

router.get('/dashboard', asyncHandler(async (req, res) => {
  res.json({ data: await getDashboard(req.user.id) });
}));

router.get('/addresses/:id', asyncHandler(async (req, res) => {
  const { rows } = await query(
    'SELECT * FROM customer_addresses WHERE id = $1 AND user_id = $2',
    [req.params.id, req.user.id]
  );
  if (!rows[0]) throw new HttpError(404, 'Address not found');
  res.json({ data: rows[0] });
}));

router.get('/addresses', asyncHandler(async (req, res) => {
  res.json({ data: await getAddresses(req.user.id) });
}));

router.post('/addresses', validate(addressSchema), asyncHandler(async (req, res) => {
  const address = await addAddress(req.user.id, req.body);
  sendCreated(res, address);
}));

router.patch('/addresses/:id', validate(addressSchema.partial()), asyncHandler(async (req, res) => {
  res.json({ data: await updateAddress(req.user.id, req.params.id, req.body) });
}));

router.delete('/addresses/:id', asyncHandler(async (req, res) => {
  await deleteAddress(req.user.id, req.params.id);
  res.status(204).send();
}));

router.post('/addresses/:id/default', asyncHandler(async (req, res) => {
  res.json({ data: await setDefaultAddress(req.user.id, req.params.id) });
}));

router.get('/addresses/:id/formatted', asyncHandler(async (req, res) => {
  const { rows } = await query(
    'SELECT * FROM customer_addresses WHERE id = $1 AND user_id = $2',
    [req.params.id, req.user.id]
  );
  if (!rows[0]) throw new HttpError(404, 'Address not found');
  res.json({ data: { line: formatAddressLine(rows[0]) } });
}));

router.get('/notifications', validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  category: z.enum(['orders', 'security', 'promotions', 'wishlist', 'messages', 'system', 'marketing']).optional(),
  q: z.string().max(120).optional(),
  archived: z.coerce.boolean().optional(),
  unreadOnly: z.coerce.boolean().optional()
}), 'query'), asyncHandler(async (req, res) => {
  const result = await getNotifications(req.user.id, req.query);
  res.json({ data: result.items, meta: { ...result.meta, unreadCount: result.unreadCount } });
}));

router.patch('/notifications/:id/read', asyncHandler(async (req, res) => {
  res.json({ data: await markNotificationRead(req.user.id, req.params.id) });
}));

router.post('/notifications/read-all', asyncHandler(async (req, res) => {
  await markAllNotificationsRead(req.user.id);
  res.json({ data: { ok: true } });
}));

router.get('/recently-viewed', asyncHandler(async (req, res) => {
  res.json({ data: await getRecentlyViewed(req.user.id) });
}));

router.post('/recently-viewed', validate(z.object({ productId: z.string().uuid() })), asyncHandler(async (req, res) => {
  await recordProductView(req.user.id, req.body.productId);
  res.status(204).send();
}));

router.delete('/recently-viewed', asyncHandler(async (req, res) => {
  await clearRecentlyViewed(req.user.id);
  res.status(204).send();
}));

router.get('/settings', asyncHandler(async (req, res) => {
  res.json({ data: await getSettings(req.user.id) });
}));

router.patch('/settings', validate(z.object({
  theme: z.enum(['system', 'light', 'dark']).optional(),
  emailOrders: z.boolean().optional(),
  emailPromotions: z.boolean().optional(),
  smsOrders: z.boolean().optional(),
  smsPromotions: z.boolean().optional(),
  pushEnabled: z.boolean().optional(),
  shareUsageData: z.boolean().optional()
})), asyncHandler(async (req, res) => {
  res.json({ data: await updateSettings(req.user.id, req.body) });
}));

router.get('/security', asyncHandler(async (req, res) => {
  res.json({ data: await getSecurityOverview(req.user.id) });
}));

router.post('/security/change-password', validate(z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8)
})), asyncHandler(async (req, res) => {
  const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  const valid = await bcrypt.compare(req.body.currentPassword, rows[0].password_hash);
  if (!valid) throw new HttpError(401, 'Current password is incorrect');

  const passwordHash = await bcrypt.hash(req.body.newPassword, 12);
  await query('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2', [passwordHash, req.user.id]);
  await recordSecurityEvent(req.user.id, 'password_changed', 'Password updated successfully', req.ip);
  await publishDomainEvent(DomainEvents.PASSWORD_CHANGED, {
    userId: req.user.id,
    changedAt: new Date().toISOString()
  }, { idempotencyKey: `security.password:${req.user.id}:${Date.now()}` });
  res.json({ data: { ok: true } });
}));

router.post('/security/logout-all', asyncHandler(async (req, res) => {
  await revokeOtherSessions(req.user.id, req.sessionId);
  await recordSecurityEvent(req.user.id, 'logout_all', 'Signed out of all other devices', req.ip);
  res.json({ data: { ok: true } });
}));

router.post('/profile/avatar', upload.single('avatar'), asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(422, 'Profile image is required');
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(req.file.mimetype)) {
    throw new HttpError(422, 'Supported formats: JPEG, PNG, WebP');
  }
  const profilePictureUrl = await toStoredAsset(req.file);
  const { rows } = await query(
    `UPDATE users SET profile_picture_url = $1, updated_at = now()
     WHERE id = $2
     RETURNING id, name, first_name, last_name, email, phone, role, preferred_language, profile_picture_url, last_login_at`,
    [profilePictureUrl, req.user.id]
  );
  res.json({ data: rows[0] });
}));

export default router;
