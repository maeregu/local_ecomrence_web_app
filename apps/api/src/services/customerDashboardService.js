import { pool, query } from '../db/index.js';
import { HttpError } from '../utils/http.js';

const RECENTLY_VIEWED_LIMIT = 20;
const ACTIVE_STATUSES = ['pending', 'confirmed', 'packed', 'shipped'];

export async function getDashboard(userId) {
  const [profile, counts, recentPurchases, recentNotifications, recentlyViewed] = await Promise.all([
    query(
      `SELECT id, first_name, last_name, name, email, phone, preferred_language, profile_picture_url, last_login_at
       FROM users WHERE id = $1`,
      [userId]
    ),
    query(
      `SELECT
         (SELECT count(*)::int FROM parent_orders WHERE customer_id = $1 AND status = ANY($2::order_status[])) AS active_orders,
         (SELECT count(*)::int FROM parent_orders WHERE customer_id = $1 AND status = 'delivered') AS completed_orders,
         (SELECT count(*)::int FROM wishlist_items WHERE user_id = $1) AS wishlist_count,
         (SELECT count(*)::int FROM customer_addresses WHERE user_id = $1) AS address_count,
         (SELECT count(*)::int FROM notifications WHERE user_id = $1 AND is_read = false) AS unread_notifications`,
      [userId, ACTIVE_STATUSES]
    ),
    query(
      `SELECT po.id, po.order_number, po.grand_total_etb, po.status, po.created_at
       FROM parent_orders po
       WHERE po.customer_id = $1
       ORDER BY po.created_at DESC
       LIMIT 5`,
      [userId]
    ),
    query(
      `SELECT id, message, category, is_read, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 5`,
      [userId]
    ),
    getRecentlyViewed(userId, 6)
  ]);

  const user = profile.rows[0];
  const stats = counts.rows[0];
  const welcomeName = user.first_name || user.name?.split(' ')[0] || 'there';

  return {
    welcomeName,
    profile: user,
    stats: {
      activeOrders: stats.active_orders,
      completedOrders: stats.completed_orders,
      wishlistCount: stats.wishlist_count,
      addressCount: stats.address_count,
      unreadNotifications: stats.unread_notifications
    },
    recentPurchases: recentPurchases.rows,
    recentNotifications: recentNotifications.rows,
    recentlyViewed
  };
}

export async function getAddresses(userId) {
  const { rows } = await query(
    `SELECT * FROM customer_addresses WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC`,
    [userId]
  );
  return rows;
}

export async function getAddress(userId, addressId) {
  const { rows } = await query(
    'SELECT * FROM customer_addresses WHERE id = $1 AND user_id = $2',
    [addressId, userId]
  );
  if (!rows[0]) throw new HttpError(404, 'Address not found');
  return rows[0];
}

export async function addAddress(userId, payload) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT count(*)::int AS count FROM customer_addresses WHERE user_id = $1', [userId]);
    const makeDefault = payload.isDefault || existing.rows[0].count === 0;

    if (makeDefault) {
      await client.query('UPDATE customer_addresses SET is_default = false, updated_at = now() WHERE user_id = $1', [userId]);
    }

    const { rows } = await client.query(
      `INSERT INTO customer_addresses (
         user_id, label, recipient_name, phone, region, city, sub_city, kebele, street,
         landmark, postal_code, delivery_instructions, is_default
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       RETURNING *`,
      [
        userId,
        payload.label || 'Home',
        payload.recipientName,
        payload.phone,
        payload.region || 'Tigray',
        payload.city || 'Mekelle',
        payload.subCity || null,
        payload.kebele,
        payload.street,
        payload.landmark || null,
        payload.postalCode || null,
        payload.deliveryInstructions || null,
        makeDefault
      ]
    );
    await client.query('COMMIT');
    return rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function updateAddress(userId, addressId, payload) {
  await getAddress(userId, addressId);
  const { rows } = await query(
    `UPDATE customer_addresses SET
       label = COALESCE($3, label),
       recipient_name = COALESCE($4, recipient_name),
       phone = COALESCE($5, phone),
       region = COALESCE($6, region),
       city = COALESCE($7, city),
       sub_city = COALESCE($8, sub_city),
       kebele = COALESCE($9, kebele),
       street = COALESCE($10, street),
       landmark = COALESCE($11, landmark),
       postal_code = COALESCE($12, postal_code),
       delivery_instructions = COALESCE($13, delivery_instructions),
       updated_at = now()
     WHERE id = $1 AND user_id = $2
     RETURNING *`,
    [
      addressId,
      userId,
      payload.label,
      payload.recipientName,
      payload.phone,
      payload.region,
      payload.city,
      payload.subCity,
      payload.kebele,
      payload.street,
      payload.landmark,
      payload.postalCode,
      payload.deliveryInstructions
    ]
  );
  return rows[0];
}

export async function deleteAddress(userId, addressId) {
  const address = await getAddress(userId, addressId);
  const { rows: all } = await query('SELECT id, is_default FROM customer_addresses WHERE user_id = $1', [userId]);

  if (all.length === 1 && address.is_default) {
    throw new HttpError(422, 'Set another default address before deleting your only saved address');
  }

  if (address.is_default && all.length > 1) {
    throw new HttpError(422, 'Choose a new default address before deleting the current default');
  }

  await query('DELETE FROM customer_addresses WHERE id = $1 AND user_id = $2', [addressId, userId]);
}

export async function setDefaultAddress(userId, addressId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await getAddress(userId, addressId);
    await client.query('UPDATE customer_addresses SET is_default = false, updated_at = now() WHERE user_id = $1', [userId]);
    const { rows } = await client.query(
      'UPDATE customer_addresses SET is_default = true, updated_at = now() WHERE id = $1 AND user_id = $2 RETURNING *',
      [addressId, userId]
    );
    await client.query('COMMIT');
    return rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function getNotifications(userId, options = {}) {
  const { listNotifications } = await import('./notificationService.js');
  return listNotifications(userId, options);
}

export async function markNotificationRead(userId, notificationId) {
  const { markRead } = await import('./notificationService.js');
  return markRead(userId, notificationId);
}

export async function markAllNotificationsRead(userId) {
  const { markAllRead } = await import('./notificationService.js');
  return markAllRead(userId);
}

export async function getRecentlyViewed(userId, limit = RECENTLY_VIEWED_LIMIT) {
  const { rows } = await query(
    `SELECT rv.viewed_at, p.*
     FROM recently_viewed rv
     JOIN products p ON p.id = rv.product_id
     WHERE rv.user_id = $1 AND p.is_active = true
     ORDER BY rv.viewed_at DESC
     LIMIT $2`,
    [userId, limit]
  );
  return rows;
}

export async function recordProductView(userId, productId) {
  const product = await query('SELECT id FROM products WHERE id = $1 AND is_active = true', [productId]);
  if (!product.rows[0]) throw new HttpError(404, 'Product not found');

  await query(
    `INSERT INTO recently_viewed (user_id, product_id, viewed_at)
     VALUES ($1, $2, now())
     ON CONFLICT (user_id, product_id)
     DO UPDATE SET viewed_at = now()`,
    [userId, productId]
  );

  await query(
    `DELETE FROM recently_viewed
     WHERE user_id = $1 AND id NOT IN (
       SELECT id FROM recently_viewed WHERE user_id = $1 ORDER BY viewed_at DESC LIMIT $2
     )`,
    [userId, RECENTLY_VIEWED_LIMIT]
  );
}

export async function clearRecentlyViewed(userId) {
  await query('DELETE FROM recently_viewed WHERE user_id = $1', [userId]);
}

export async function getSettings(userId) {
  const { rows } = await query(
    `INSERT INTO user_settings (user_id) VALUES ($1)
     ON CONFLICT (user_id) DO NOTHING
     RETURNING *`,
    [userId]
  );
  if (rows[0]) return rows[0];

  const existing = await query('SELECT * FROM user_settings WHERE user_id = $1', [userId]);
  return existing.rows[0];
}

export async function updateSettings(userId, payload) {
  await getSettings(userId);
  const { rows } = await query(
    `UPDATE user_settings SET
       theme = COALESCE($2, theme),
       email_orders = COALESCE($3, email_orders),
       email_promotions = COALESCE($4, email_promotions),
       sms_orders = COALESCE($5, sms_orders),
       sms_promotions = COALESCE($6, sms_promotions),
       push_enabled = COALESCE($7, push_enabled),
       share_usage_data = COALESCE($8, share_usage_data),
       updated_at = now()
     WHERE user_id = $1
     RETURNING *`,
    [
      userId,
      payload.theme,
      payload.emailOrders,
      payload.emailPromotions,
      payload.smsOrders,
      payload.smsPromotions,
      payload.pushEnabled,
      payload.shareUsageData
    ]
  );
  await syncNotificationPreferences(userId, payload);
  return rows[0];
}

async function syncNotificationPreferences(userId, payload) {
  const { updatePreferences } = await import('./notificationService.js');
  const preferences = [];
  if (payload.emailOrders !== undefined) {
    preferences.push({ category: 'orders', channel: 'email', enabled: payload.emailOrders });
  }
  if (payload.emailPromotions !== undefined) {
    preferences.push({ category: 'promotions', channel: 'email', enabled: payload.emailPromotions });
    preferences.push({ category: 'marketing', channel: 'email', enabled: payload.emailPromotions });
  }
  if (payload.smsOrders !== undefined) {
    preferences.push({ category: 'orders', channel: 'sms', enabled: payload.smsOrders });
  }
  if (payload.smsPromotions !== undefined) {
    preferences.push({ category: 'promotions', channel: 'sms', enabled: payload.smsPromotions });
  }
  if (payload.pushEnabled !== undefined) {
    for (const category of ['orders', 'security', 'promotions', 'wishlist', 'messages', 'system']) {
      preferences.push({ category, channel: 'push', enabled: payload.pushEnabled });
    }
  }
  if (preferences.length) await updatePreferences(userId, preferences);
}

export async function getSecurityOverview(userId) {
  const [sessions, events, user] = await Promise.all([
    query(
      `SELECT id, user_agent, ip_address, created_at, last_seen_at
       FROM user_sessions
       WHERE user_id = $1 AND revoked_at IS NULL
       ORDER BY last_seen_at DESC`,
      [userId]
    ),
    query(
      `SELECT id, event_type, description, ip_address, created_at
       FROM security_events
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 10`,
      [userId]
    ),
    query('SELECT last_login_at FROM users WHERE id = $1', [userId])
  ]);

  return {
    twoFactorEnabled: true,
    lastLoginAt: user.rows[0]?.last_login_at,
    activeSessions: sessions.rows,
    recentActivity: events.rows
  };
}

export async function recordSecurityEvent(userId, eventType, description, ipAddress = null) {
  await query(
    'INSERT INTO security_events (user_id, event_type, description, ip_address) VALUES ($1, $2, $3, $4)',
    [userId, eventType, description, ipAddress]
  );
}

export async function createSession(userId, { userAgent, ipAddress } = {}) {
  const { rows } = await query(
    `INSERT INTO user_sessions (user_id, user_agent, ip_address)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [userId, userAgent || null, ipAddress || null]
  );
  return rows[0].id;
}

export async function touchSession(sessionId) {
  if (!sessionId) return;
  await query('UPDATE user_sessions SET last_seen_at = now() WHERE id = $1 AND revoked_at IS NULL', [sessionId]);
}

export async function revokeSession(userId, sessionId) {
  const { rows } = await query(
    `UPDATE user_sessions SET revoked_at = now()
     WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
     RETURNING id`,
    [sessionId, userId]
  );
  if (!rows[0]) throw new HttpError(404, 'Session not found');
}

export async function revokeOtherSessions(userId, currentSessionId) {
  await query(
    `UPDATE user_sessions SET revoked_at = now()
     WHERE user_id = $1 AND revoked_at IS NULL AND id <> $2`,
    [userId, currentSessionId]
  );
}

export async function isSessionActive(sessionId) {
  if (!sessionId) return true;
  const { rows } = await query(
    'SELECT id FROM user_sessions WHERE id = $1 AND revoked_at IS NULL',
    [sessionId]
  );
  return Boolean(rows[0]);
}

export function formatAddressLine(address) {
  const parts = [
    address.street,
    address.kebele,
    address.sub_city,
    address.city,
    address.region
  ].filter(Boolean);
  if (address.landmark) parts.push(`Near ${address.landmark}`);
  return parts.join(', ');
}
