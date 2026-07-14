import { query, pool } from '../db/index.js';
import { HttpError } from '../utils/http.js';
import { DomainEvents } from './domainEvents.js';
import { deliver } from './notifications/providers.js';
import { renderNotificationTemplate } from './notifications/templateEngine.js';

const DEFAULT_CHANNELS = ['in_app'];

const MANDATORY_CHANNELS = {
  security: new Set(['in_app', 'email'])
};

const CATEGORY_CHANNEL_DEFAULTS = {
  orders: ['in_app', 'email', 'sms'],
  security: ['in_app', 'email', 'sms'],
  promotions: ['in_app', 'email'],
  marketing: ['in_app', 'email'],
  wishlist: ['in_app', 'email'],
  messages: ['in_app', 'push'],
  system: ['in_app']
};

const EVENT_SPECS = {
  [DomainEvents.ORDER_CREATED]: {
    templateSlug: 'order_confirmation',
    category: 'orders',
    build: (p) => [{
      userId: p.customerId,
      title: 'Order placed',
      message: `Order ${p.orderNumber} placed successfully with ${p.vendorCount} vendor shipment(s).`,
      channels: ['in_app', 'email'],
      idempotencyKey: `order.created:${p.parentOrderId}`,
      metadata: p,
      variables: { orderNumber: p.orderNumber, total: p.grandTotalEtb }
    }]
  },
  [DomainEvents.ORDER_CONFIRMED]: { category: 'orders', status: 'confirmed' },
  [DomainEvents.ORDER_PACKED]: { category: 'orders', status: 'packed' },
  [DomainEvents.ORDER_SHIPPED]: { category: 'orders', status: 'shipped', templateSlug: 'order_shipped' },
  [DomainEvents.ORDER_DELIVERED]: { category: 'orders', status: 'delivered', templateSlug: 'order_delivered' },
  [DomainEvents.ORDER_CANCELLED]: { category: 'orders', status: 'cancelled' },
  [DomainEvents.VENDOR_NEW_ORDER]: {
    category: 'orders',
    build: (p) => [{
      userId: p.vendorUserId,
      title: 'New order',
      message: `New order ${p.orderNumber} received.`,
      channels: ['in_app', 'email'],
      notificationType: 'new_order',
      idempotencyKey: `vendor.new_order:${p.orderId}`,
      metadata: p
    }]
  },
  [DomainEvents.VENDOR_LOW_STOCK]: {
    category: 'system',
    build: (p) => [{
      userId: p.vendorUserId,
      title: 'Low stock alert',
      message: `${p.productName} has only ${p.stock} units left.`,
      channels: ['in_app', 'email'],
      notificationType: 'low_stock',
      idempotencyKey: `vendor.low_stock:${p.productId}:${p.stock}`,
      metadata: p
    }]
  },
  [DomainEvents.VENDOR_APPROVED]: {
    category: 'system',
    templateSlug: 'vendor_approval',
    build: (p) => [{
      userId: p.vendorUserId,
      title: 'Store approved',
      message: `Your store ${p.storeName} has been approved.`,
      channels: ['in_app', 'email'],
      idempotencyKey: `vendor.approved:${p.vendorId}`,
      metadata: p,
      variables: { storeName: p.storeName }
    }]
  },
  [DomainEvents.VENDOR_SUSPENDED]: {
    category: 'system',
    build: (p) => [{
      userId: p.vendorUserId,
      title: 'Store suspended',
      message: p.reason || 'Your vendor account has been suspended.',
      channels: ['in_app', 'email'],
      idempotencyKey: `vendor.suspended:${p.vendorId}`,
      metadata: p
    }]
  },
  [DomainEvents.REVIEW_RECEIVED]: {
    category: 'system',
    build: (p) => [{
      userId: p.vendorUserId,
      title: 'New review',
      message: `New ${p.rating}-star review on ${p.productName}.`,
      channels: ['in_app'],
      notificationType: 'review_received',
      idempotencyKey: `review.received:${p.reviewId}`,
      metadata: p
    }]
  },
  [DomainEvents.REVIEW_REPLIED]: {
    category: 'system',
    build: (p) => [{
      userId: p.customerId,
      title: 'Vendor replied to your review',
      message: p.replyPreview || 'A vendor replied to your review.',
      channels: ['in_app', 'email'],
      idempotencyKey: `review.replied:${p.reviewId}`,
      metadata: p
    }]
  },
  [DomainEvents.PRICE_DROPPED]: {
    category: 'wishlist',
    build: (p) => [{
      userId: p.userId,
      title: 'Price drop',
      message: `${p.productName} is now ${p.priceEtb} ETB (alert: ${p.targetPriceEtb} ETB).`,
      channels: ['in_app', 'email'],
      idempotencyKey: `wishlist.price:${p.productId}:${p.userId}`,
      metadata: p
    }]
  },
  [DomainEvents.BACK_IN_STOCK]: {
    category: 'wishlist',
    build: (p) => [{
      userId: p.userId,
      title: 'Back in stock',
      message: `${p.productName} is available again.`,
      channels: ['in_app', 'email'],
      idempotencyKey: `wishlist.stock:${p.productId}:${p.userId}`,
      metadata: p
    }]
  },
  [DomainEvents.MESSAGE_RECEIVED]: {
    category: 'messages',
    build: (p) => [{
      userId: p.recipientId,
      title: 'New message',
      message: p.subject ? `New message: ${p.subject}` : 'You have a new message.',
      channels: ['in_app', 'push'],
      idempotencyKey: `message:${p.messageId}`,
      metadata: p
    }]
  },
  [DomainEvents.PASSWORD_CHANGED]: {
    category: 'security',
    build: (p) => [{
      userId: p.userId,
      title: 'Password changed',
      message: 'Your password was changed successfully.',
      channels: ['in_app', 'email', 'sms'],
      idempotencyKey: `security.password:${p.userId}:${p.changedAt || 'now'}`,
      metadata: p
    }]
  },
  [DomainEvents.SECURITY_ALERT]: {
    category: 'security',
    templateSlug: 'security_alert',
    build: (p) => [{
      userId: p.userId,
      title: 'Security alert',
      message: p.message,
      channels: ['in_app', 'email', 'sms'],
      idempotencyKey: p.idempotencyKey || `security.alert:${p.userId}:${Date.now()}`,
      metadata: p,
      variables: { message: p.message }
    }]
  },
  [DomainEvents.LOGIN_SUCCESS]: {
    category: 'security',
    build: (p) => [{
      userId: p.userId,
      title: 'New login',
      message: 'You signed in to Mekelle Market.',
      channels: ['in_app'],
      idempotencyKey: `security.login:${p.userId}:${p.sessionId || p.loginAt}`,
      metadata: p
    }]
  },
  [DomainEvents.PROMOTION_STARTED]: {
    category: 'promotions',
    templateSlug: 'promotion',
    build: (p) => (p.userIds || []).map((userId) => ({
      userId,
      title: p.title || 'New promotion',
      message: p.message,
      channels: ['in_app', 'email'],
      idempotencyKey: `promotion.started:${p.promotionId}:${userId}`,
      metadata: p,
      variables: { title: p.title, message: p.message }
    }))
  },
  [DomainEvents.ADMIN_VENDOR_APPLICATION]: {
    category: 'system',
    build: (p) => (p.adminUserIds || []).map((userId) => ({
      userId,
      title: 'Vendor application',
      message: `New vendor application from ${p.businessName}.`,
      channels: ['in_app', 'email'],
      idempotencyKey: `admin.vendor_app:${p.vendorId}:${userId}`,
      metadata: p
    }))
  },
  [DomainEvents.ADMIN_DISPUTE]: {
    category: 'system',
    build: (p) => [{
      userId: p.adminUserId,
      title: 'Dispute update',
      message: p.message,
      channels: ['in_app', 'email'],
      idempotencyKey: `admin.dispute:${p.disputeId}:${p.adminUserId}`,
      metadata: p
    }]
  }
};

function buildOrderStatusNotifications(eventType, payload) {
  const spec = EVENT_SPECS[eventType];
  const status = spec.status;
  const msgs = [];
  if (payload.customerId) {
    msgs.push({
      userId: payload.customerId,
      title: `Order ${status}`,
      message: `Order ${payload.orderNumber} is now ${status}.`,
      channels: ['in_app', 'email', 'sms'],
      category: 'orders',
      eventType,
      templateSlug: spec.templateSlug || 'order_update',
      idempotencyKey: `${eventType}:${payload.orderId}:${payload.customerId}`,
      metadata: payload,
      variables: { orderNumber: payload.orderNumber, status }
    });
  }
  return msgs;
}

export async function processDomainEvent(eventType, payload, { outboxId, client } = {}) {
  const db = client || { query };
  let notifications = [];

  const spec = EVENT_SPECS[eventType];
  if (spec?.build) {
    notifications = await spec.build(payload);
  } else if (spec?.status) {
    notifications = buildOrderStatusNotifications(eventType, payload);
  }

  const results = [];
  for (const n of notifications) {
    results.push(await createNotification({
      ...n,
      eventType,
      outboxId
    }, { client: db }));
  }
  return results;
}

export async function isChannelEnabled(userId, category, channel) {
  if (MANDATORY_CHANNELS[category]?.has(channel)) return true;
  const pref = await query(
    'SELECT enabled FROM notification_preferences WHERE user_id = $1 AND category = $2 AND channel = $3',
    [userId, category, channel]
  );
  if (pref.rows[0]) return pref.rows[0].enabled;
  return (CATEGORY_CHANNEL_DEFAULTS[category] || DEFAULT_CHANNELS).includes(channel);
}

export async function createNotification({
  userId,
  title,
  message,
  category = 'system',
  eventType,
  channels = DEFAULT_CHANNELS,
  notificationType,
  metadata = {},
  idempotencyKey,
  templateSlug,
  variables = {},
  scheduledFor,
  locale
}, { client } = {}) {
  const db = client || { query };

  let userLocale = locale;
  if (!userLocale && userId) {
    const userRow = await db.query('SELECT preferred_language FROM users WHERE id = $1', [userId]);
    userLocale = userRow.rows[0]?.preferred_language || 'en';
  }
  userLocale = ['en', 'ti', 'am'].includes(userLocale) ? userLocale : 'en';

  if (scheduledFor && new Date(scheduledFor) > new Date()) {
    const { rows } = await db.query(
      `INSERT INTO notification_scheduled (user_id, event_type, category, channels, title, message, payload, scheduled_for, idempotency_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [userId, eventType, category, channels, title, message, JSON.stringify({ metadata, templateSlug, variables, notificationType }), scheduledFor, idempotencyKey]
    );
    return { scheduled: true, id: rows[0].id };
  }

  if (idempotencyKey) {
    const dup = await db.query(
      'SELECT id FROM notifications WHERE user_id = $1 AND idempotency_key = $2',
      [userId, idempotencyKey]
    );
    if (dup.rows[0]) return { duplicate: true, id: dup.rows[0].id };
  }

  let localizedTitle = title;
  let localizedMessage = message;
  if (templateSlug) {
    const rendered = await renderNotificationTemplate(templateSlug, 'in_app', variables, userLocale)
      || await renderNotificationTemplate(templateSlug, 'email', variables, userLocale)
      || await renderNotificationTemplate(templateSlug, 'sms', variables, userLocale);
    if (rendered) {
      localizedTitle = rendered.subject || localizedTitle;
      localizedMessage = rendered.body || localizedMessage;
    }
  }

  const { rows } = await db.query(
    `INSERT INTO notifications (user_id, channel, category, notification_type, title, message, event_type, metadata, idempotency_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
    [userId, 'in_app', category, notificationType || eventType || 'system', localizedTitle || category, localizedMessage, eventType, JSON.stringify({ ...metadata, locale: userLocale }), idempotencyKey]
  );
  const notification = rows[0];

  const enabledChannels = [];
  for (const ch of channels) {
    if (await isChannelEnabled(userId, category, ch)) enabledChannels.push(ch);
  }
  if (!enabledChannels.includes('in_app')) enabledChannels.unshift('in_app');

  for (const channel of enabledChannels) {
    await enqueueDelivery(notification, channel, { templateSlug, variables, db, locale: userLocale });
  }

  return notification;
}

async function enqueueDelivery(notification, channel, { templateSlug, variables, db, locale = 'en' }) {
  let subject = notification.title;
  let body = notification.message;
  let html = null;

  if (templateSlug) {
    const rendered = await renderNotificationTemplate(templateSlug, channel, variables, locale);
    if (rendered) {
      subject = rendered.subject || subject;
      body = rendered.body || body;
      html = rendered.html;
    }
  }

  const { rows } = await db.query(
    `INSERT INTO notification_deliveries (notification_id, channel, provider, status)
     VALUES ($1, $2, $3, 'pending') RETURNING *`,
    [notification.id, channel, channel === 'in_app' ? 'in_app' : `${channel}_console`]
  );

  try {
    const result = await deliver(channel, {
      notificationId: notification.id,
      userId: notification.user_id,
      title: subject,
      message: body,
      html,
      category: notification.category,
      eventType: notification.event_type,
      metadata: notification.metadata,
      templateSlug,
      variables
    });
    await db.query(
      `UPDATE notification_deliveries SET status = $2, provider = $3, provider_message_id = $4,
       delivered_at = $5, attempts = attempts + 1, updated_at = now() WHERE id = $1`,
      [rows[0].id, result.status, result.provider, result.providerMessageId, result.deliveredAt || new Date()]
    );
  } catch (error) {
    await db.query(
      `UPDATE notification_deliveries SET status = 'failed', attempts = attempts + 1, last_error = $2,
       next_retry_at = now() + interval '1 minute', updated_at = now() WHERE id = $1`,
      [rows[0].id, error.message]
    );
  }
}

export async function listNotifications(userId, { page = 1, limit = 20, category, q, archived = false, unreadOnly = false } = {}) {
  const offset = (page - 1) * limit;
  const params = [userId, archived];
  let where = 'WHERE user_id = $1 AND is_archived = $2';
  if (category) { params.push(category); where += ` AND category = $${params.length}`; }
  if (unreadOnly) where += ' AND is_read = false';
  if (q) { params.push(`%${q}%`); where += ` AND (message ILIKE $${params.length} OR title ILIKE $${params.length})`; }
  params.push(limit, offset);

  const { rows } = await query(
    `SELECT id, title, message, category, channel, event_type, is_read, is_archived, metadata, created_at
     FROM notifications ${where} ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  const unread = await query(
    'SELECT count(*)::int AS count FROM notifications WHERE user_id = $1 AND is_read = false AND is_archived = false',
    [userId]
  );
  return { items: rows, unreadCount: unread.rows[0].count, meta: { page, limit } };
}

export async function getUnreadCount(userId) {
  const { rows } = await query(
    'SELECT count(*)::int AS count FROM notifications WHERE user_id = $1 AND is_read = false AND is_archived = false',
    [userId]
  );
  return rows[0].count;
}

export async function markRead(userId, notificationId) {
  const { rows } = await query(
    `UPDATE notifications SET is_read = true, updated_at = now() WHERE id = $1 AND user_id = $2 RETURNING *`,
    [notificationId, userId]
  );
  if (!rows[0]) throw new HttpError(404, 'Notification not found');
  await recordDeliveryMetric(notificationId, 'opened');
  return rows[0];
}

export async function markUnread(userId, notificationId) {
  const { rows } = await query(
    `UPDATE notifications SET is_read = false, updated_at = now() WHERE id = $1 AND user_id = $2 RETURNING *`,
    [notificationId, userId]
  );
  if (!rows[0]) throw new HttpError(404, 'Notification not found');
  return rows[0];
}

export async function markAllRead(userId) {
  await query('UPDATE notifications SET is_read = true, updated_at = now() WHERE user_id = $1 AND is_read = false', [userId]);
}

export async function archiveNotification(userId, notificationId) {
  const { rows } = await query(
    `UPDATE notifications SET is_archived = true, updated_at = now() WHERE id = $1 AND user_id = $2 RETURNING *`,
    [notificationId, userId]
  );
  if (!rows[0]) throw new HttpError(404, 'Notification not found');
  return rows[0];
}

export async function deleteNotification(userId, notificationId) {
  const { rowCount } = await query('DELETE FROM notifications WHERE id = $1 AND user_id = $2', [notificationId, userId]);
  if (!rowCount) throw new HttpError(404, 'Notification not found');
  return { ok: true };
}

export async function getPreferences(userId) {
  const { rows } = await query('SELECT * FROM notification_preferences WHERE user_id = $1 ORDER BY category, channel', [userId]);
  return rows;
}

export async function updatePreferences(userId, preferences = []) {
  for (const pref of preferences) {
    const enabled = MANDATORY_CHANNELS[pref.category]?.has(pref.channel) ? true : pref.enabled;
    await query(
      `INSERT INTO notification_preferences (user_id, category, channel, enabled)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, category, channel) DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = now()`,
      [userId, pref.category, pref.channel, enabled]
    );
  }
  return getPreferences(userId);
}

export async function registerPushToken(userId, { token, platform }) {
  const { rows } = await query(
    `INSERT INTO push_device_tokens (user_id, token, platform) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, token) DO UPDATE SET is_active = true, platform = EXCLUDED.platform, updated_at = now() RETURNING *`,
    [userId, token, platform]
  );
  return rows[0];
}

export async function processScheduledNotifications() {
  const due = await query(
    `SELECT * FROM notification_scheduled WHERE status = 'pending' AND scheduled_for <= now() LIMIT 50`
  );
  let sent = 0;
  for (const row of due.rows) {
    try {
      const payload = row.payload || {};
      await createNotification({
        userId: row.user_id,
        title: row.title,
        message: row.message,
        category: row.category,
        eventType: row.event_type,
        channels: row.channels,
        metadata: payload.metadata,
        templateSlug: payload.templateSlug,
        variables: payload.variables,
        notificationType: payload.notificationType,
        idempotencyKey: row.idempotency_key
      });
      await query(`UPDATE notification_scheduled SET status = 'sent', sent_at = now() WHERE id = $1`, [row.id]);
      sent += 1;
    } catch (error) {
      await query(`UPDATE notification_scheduled SET status = 'failed' WHERE id = $1`, [row.id]);
    }
  }
  return { sent };
}

export async function processDeliveryRetries() {
  const pending = await query(
    `SELECT d.*, n.user_id, n.title, n.message, n.category, n.event_type, n.metadata
     FROM notification_deliveries d
     JOIN notifications n ON n.id = d.notification_id
     WHERE d.status = 'failed' AND d.attempts < d.max_attempts AND d.next_retry_at <= now()
     LIMIT 25`
  );
  let retried = 0;
  for (const row of pending.rows) {
    const backoffMinutes = Math.min(60, 2 ** row.attempts);
    try {
      await deliver(row.channel, {
        notificationId: row.notification_id,
        userId: row.user_id,
        title: row.title,
        message: row.message,
        category: row.category,
        eventType: row.event_type,
        metadata: row.metadata
      });
      await query(
        `UPDATE notification_deliveries SET status = 'delivered', delivered_at = now(), attempts = attempts + 1, updated_at = now() WHERE id = $1`,
        [row.id]
      );
    } catch (error) {
      await query(
        `UPDATE notification_deliveries SET attempts = attempts + 1, last_error = $2,
         next_retry_at = now() + ($3 || ' minutes')::interval, updated_at = now() WHERE id = $1`,
        [row.id, error.message, String(backoffMinutes)]
      );
    }
    retried += 1;
  }
  return { retried };
}

export async function getDeliveryAnalytics({ userId, days = 30 } = {}) {
  const params = [days];
  let userClause = '';
  if (userId) { params.push(userId); userClause = `AND n.user_id = $${params.length}`; }
  const { rows } = await query(
    `SELECT d.status, count(*)::int AS count
     FROM notification_deliveries d
     JOIN notifications n ON n.id = d.notification_id
     WHERE d.created_at >= now() - ($1 || ' days')::interval ${userClause}
     GROUP BY d.status`,
    params
  );
  const summary = Object.fromEntries(rows.map((r) => [r.status, r.count]));
  return {
    delivered: summary.delivered || 0,
    failed: summary.failed || 0,
    opened: summary.opened || 0,
    clicked: summary.clicked || 0,
    dismissed: summary.dismissed || 0,
    optOut: summary.opt_out || 0,
    pending: summary.pending || 0,
    byStatus: rows
  };
}

async function recordDeliveryMetric(notificationId, status) {
  if (status === 'opened') {
    await query(
      `UPDATE notification_deliveries SET status = 'opened', opened_at = now(), updated_at = now()
       WHERE notification_id = $1 AND channel = 'in_app'`,
      [notificationId]
    );
  } else if (status === 'clicked') {
    await query(
      `UPDATE notification_deliveries SET status = 'clicked', clicked_at = now(), updated_at = now()
       WHERE notification_id = $1 AND channel = 'in_app'`,
      [notificationId]
    );
  }
}

export async function recordNotificationClick(userId, notificationId) {
  const owned = await query('SELECT id FROM notifications WHERE id = $1 AND user_id = $2', [notificationId, userId]);
  if (!owned.rows[0]) throw new HttpError(404, 'Notification not found');
  await recordDeliveryMetric(notificationId, 'clicked');
  return { ok: true };
}

export async function recordNotificationOptOut(userId, category, channel) {
  if (MANDATORY_CHANNELS[category]?.has(channel)) {
    throw new HttpError(422, `${category} ${channel} notifications are required and cannot be disabled`);
  }
  await updatePreferences(userId, [{ category, channel, enabled: false }]);
  return { ok: true };
}

// Convenience emit for direct use (bypasses outbox when needed inside transactions)
export async function emitNotification(spec, { client } = {}) {
  return createNotification(spec, { client });
}

export async function notifyVendorUser(vendorId, spec) {
  const vendor = await query('SELECT user_id FROM vendors WHERE id = $1', [vendorId]);
  if (!vendor.rows[0]) return null;
  return createNotification({ ...spec, userId: vendor.rows[0].user_id });
}

export async function runNotificationWorkers() {
  const [scheduled, retries] = await Promise.all([
    processScheduledNotifications(),
    processDeliveryRetries()
  ]);
  return { scheduled, retries };
}
