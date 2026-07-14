import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/http.js';
import {
  archiveNotification,
  deleteNotification,
  getDeliveryAnalytics,
  getPreferences,
  getUnreadCount,
  listNotifications,
  markAllRead,
  markRead,
  markUnread,
  registerPushToken,
  recordNotificationClick,
  recordNotificationOptOut,
  runNotificationWorkers,
  updatePreferences
} from '../services/notificationService.js';

const router = Router();
router.use(authenticate);

const listSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  category: z.enum(['orders', 'security', 'promotions', 'wishlist', 'messages', 'system', 'marketing']).optional(),
  q: z.string().max(120).optional(),
  archived: z.coerce.boolean().optional(),
  unreadOnly: z.coerce.boolean().optional()
});

router.get('/', validate(listSchema, 'query'), asyncHandler(async (req, res) => {
  const result = await listNotifications(req.user.id, req.query);
  res.json({ data: result.items, meta: { ...result.meta, unreadCount: result.unreadCount } });
}));

router.get('/unread-count', asyncHandler(async (req, res) => {
  res.json({ data: { count: await getUnreadCount(req.user.id) } });
}));

router.patch('/:id/read', asyncHandler(async (req, res) => {
  res.json({ data: await markRead(req.user.id, req.params.id) });
}));

router.patch('/:id/unread', asyncHandler(async (req, res) => {
  res.json({ data: await markUnread(req.user.id, req.params.id) });
}));

router.post('/read-all', asyncHandler(async (req, res) => {
  await markAllRead(req.user.id);
  res.json({ data: { ok: true } });
}));

router.patch('/:id/archive', asyncHandler(async (req, res) => {
  res.json({ data: await archiveNotification(req.user.id, req.params.id) });
}));

router.post('/:id/click', asyncHandler(async (req, res) => {
  res.json({ data: await recordNotificationClick(req.user.id, req.params.id) });
}));

router.post('/opt-out', validate(z.object({
  category: z.string(),
  channel: z.enum(['in_app', 'email', 'sms', 'push'])
})), asyncHandler(async (req, res) => {
  res.json({ data: await recordNotificationOptOut(req.user.id, req.body.category, req.body.channel) });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  res.json({ data: await deleteNotification(req.user.id, req.params.id) });
}));

router.get('/preferences', asyncHandler(async (req, res) => {
  res.json({ data: await getPreferences(req.user.id) });
}));

router.patch('/preferences', validate(z.object({
  preferences: z.array(z.object({
    category: z.string(),
    channel: z.enum(['in_app', 'email', 'sms', 'push']),
    enabled: z.boolean()
  }))
})), asyncHandler(async (req, res) => {
  res.json({ data: await updatePreferences(req.user.id, req.body.preferences) });
}));

router.post('/push/register', validate(z.object({
  token: z.string().min(10),
  platform: z.enum(['web', 'android', 'ios'])
})), asyncHandler(async (req, res) => {
  res.json({ data: await registerPushToken(req.user.id, req.body) });
}));

router.get('/analytics', asyncHandler(async (req, res) => {
  const days = Number(req.query.days) || 30;
  res.json({ data: await getDeliveryAnalytics({ userId: req.user.id, days }) });
}));

router.post('/workers/run', asyncHandler(async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin only' });
  }
  res.json({ data: await runNotificationWorkers() });
}));

export default router;
