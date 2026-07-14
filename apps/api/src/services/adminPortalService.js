import { pool, query } from '../db/index.js';
import { HttpError } from '../utils/http.js';
import { publishDomainEvent, DomainEvents } from './eventBus.js';
import { createNotification } from './notificationService.js';

export const ADMIN_ROLES = ['super_admin', 'operations', 'support', 'finance', 'content_moderator', 'analyst_readonly'];

export const PERMISSION_MATRIX = {
  super_admin: ['*'],
  operations: ['dashboard', 'users', 'vendors', 'products', 'orders', 'categories', 'inventory', 'delivery_zones', 'analytics', 'reports', 'health', 'notifications', 'settings'],
  support: ['dashboard', 'customers', 'orders:read', 'support', 'disputes', 'notifications', 'reviews:read'],
  finance: ['dashboard', 'payments', 'reports', 'analytics', 'coupons'],
  content_moderator: ['dashboard', 'products', 'reviews', 'categories', 'content'],
  analyst_readonly: ['dashboard', 'analytics', 'reports', 'audit:read', 'health:read']
};

export function hasPermission(adminRole, permission) {
  const grants = PERMISSION_MATRIX[adminRole] || [];
  if (grants.includes('*')) return true;
  if (grants.includes(permission)) return true;
  const [base] = permission.split(':');
  return grants.includes(`${base}:read`) && permission.endsWith(':read');
}

export async function getAdminProfile(userId) {
  const { rows } = await query(
    `SELECT ap.*, u.name, u.email FROM admin_profiles ap
     JOIN users u ON u.id = ap.user_id WHERE ap.user_id = $1`,
    [userId]
  );
  if (rows[0]) return rows[0];

  const user = await query('SELECT id, role FROM users WHERE id = $1', [userId]);
  if (user.rows[0]?.role !== 'admin') {
    throw new HttpError(403, 'Admin profile not found');
  }

  // Never auto-elevate to super_admin in production.
  const allowBootstrap = process.env.NODE_ENV !== 'production'
    && process.env.ALLOW_AUTO_SUPER_ADMIN !== 'false';
  if (!allowBootstrap) {
    throw new HttpError(403, 'Admin profile required. Ask a super admin to provision your role.');
  }

  const created = await query(
    `INSERT INTO admin_profiles (user_id, admin_role) VALUES ($1, 'super_admin')
     ON CONFLICT (user_id) DO NOTHING RETURNING *`,
    [userId]
  );
  if (!created.rows[0]) {
    const again = await query(
      `SELECT ap.*, u.name, u.email FROM admin_profiles ap
       JOIN users u ON u.id = ap.user_id WHERE ap.user_id = $1`,
      [userId]
    );
    return again.rows[0];
  }
  return { ...created.rows[0], name: null, email: null };
}

export async function assertPermission(userId, permission) {
  const profile = await getAdminProfile(userId);
  if (!hasPermission(profile.admin_role, permission)) {
    throw new HttpError(403, 'Insufficient admin permissions');
  }
  return profile;
}

export async function recordAudit(clientOrNull, { adminId, action, resourceType, resourceId, before, after, reason, ip }) {
  const sql = `INSERT INTO audit_logs (admin_id, action, resource_type, resource_id, before_state, after_state, reason, ip_address)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`;
  const params = [adminId, action, resourceType, resourceId || null, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null, reason || null, ip || null];
  if (clientOrNull) {
    const { rows } = await clientOrNull.query(sql, params);
    return rows[0];
  }
  const { rows } = await query(sql, params);
  return rows[0];
}

async function nextNumber(prefix, table, column) {
  const { rows } = await query(`SELECT count(*)::int AS c FROM ${table}`);
  return `${prefix}-${String(rows[0].c + 1).padStart(6, '0')}`;
}

// ── Dashboard ────────────────────────────────────────────────────

export async function getDashboard() {
  const [revenue, counts, pending, health] = await Promise.all([
    query(
      `SELECT
         coalesce(sum(total_etb) FILTER (WHERE created_at >= date_trunc('day', now()) AND status != 'cancelled'), 0) AS today,
         coalesce(sum(total_etb) FILTER (WHERE created_at >= date_trunc('week', now()) AND status != 'cancelled'), 0) AS weekly,
         coalesce(sum(total_etb) FILTER (WHERE created_at >= date_trunc('month', now()) AND status != 'cancelled'), 0) AS monthly
       FROM orders`
    ),
    query(
      `SELECT
         (SELECT count(*)::int FROM orders WHERE created_at >= date_trunc('day', now())) AS orders_today,
         (SELECT count(*)::int FROM vendors WHERE status = 'approved') AS active_vendors,
         (SELECT count(*)::int FROM users WHERE role = 'customer') AS customers,
         (SELECT count(*)::int FROM products WHERE is_active = true AND deleted_at IS NULL) AS products`
    ),
    query(
      `SELECT
         (SELECT count(*)::int FROM vendors WHERE status = 'pending') AS pending_vendors,
         (SELECT count(*)::int FROM disputes WHERE status IN ('open', 'investigating', 'escalated')) AS pending_disputes,
         (SELECT count(*)::int FROM support_tickets WHERE status IN ('open', 'in_progress', 'waiting')) AS open_tickets,
         (SELECT count(*)::int FROM products WHERE stock <= low_stock_threshold AND is_active = true AND deleted_at IS NULL) AS low_stock`
    ),
    getPlatformHealth()
  ]);

  const activity = await query(
    `SELECT al.id, al.action, al.resource_type, al.created_at, u.name AS admin_name
     FROM audit_logs al JOIN users u ON u.id = al.admin_id
     ORDER BY al.created_at DESC LIMIT 10`
  );

  return {
    revenue: {
      today: Number(revenue.rows[0].today),
      weekly: Number(revenue.rows[0].weekly),
      monthly: Number(revenue.rows[0].monthly)
    },
    ordersToday: counts.rows[0].orders_today,
    activeVendors: counts.rows[0].active_vendors,
    customers: counts.rows[0].customers,
    products: counts.rows[0].products,
    pendingVendorApprovals: pending.rows[0].pending_vendors,
    pendingDisputes: pending.rows[0].pending_disputes,
    openSupportTickets: pending.rows[0].open_tickets,
    lowStockAlerts: pending.rows[0].low_stock,
    platformHealth: health,
    recentActivity: activity.rows
  };
}

// ── Users ────────────────────────────────────────────────────────

export async function getUsers({ page = 1, limit = 20, q, role } = {}) {
  const offset = (page - 1) * limit;
  const params = [];
  let where = '1=1';
  if (role) { params.push(role); where += ` AND role = $${params.length}`; }
  if (q) { params.push(`%${q}%`); where += ` AND (name ILIKE $${params.length} OR email ILIKE $${params.length})`; }
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT id, name, email, phone, role, is_suspended, created_at FROM users
     WHERE ${where} ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  const total = await query(`SELECT count(*)::int AS total FROM users WHERE ${where}`, params.slice(0, -2));
  return { items: rows, meta: { page, limit, total: total.rows[0].total } };
}

export async function getUser(userId) {
  const { rows } = await query(
    `SELECT id, name, email, phone, role, is_suspended, suspended_reason, suspended_at, created_at FROM users WHERE id = $1`,
    [userId]
  );
  if (!rows[0]) throw new HttpError(404, 'User not found');
  const note = await query('SELECT note FROM admin_internal_notes WHERE resource_type = $1 AND resource_id = $2', ['customer', userId]);
  return { ...rows[0], internalNote: note.rows[0]?.note || null };
}

export async function suspendUser(adminId, userId, reason, ip) {
  const before = await getUser(userId);
  const { rows } = await query(
    `UPDATE users SET is_suspended = true, suspended_reason = $2, suspended_at = now(), updated_at = now()
     WHERE id = $1 RETURNING *`,
    [userId, reason]
  );
  if (!rows[0]) throw new HttpError(404, 'User not found');
  await recordAudit(null, { adminId, action: 'user.suspend', resourceType: 'user', resourceId: userId, before, after: rows[0], reason, ip });
  return rows[0];
}

export async function restoreUser(adminId, userId, ip) {
  const before = await getUser(userId);
  const { rows } = await query(
    `UPDATE users SET is_suspended = false, suspended_reason = NULL, suspended_at = NULL, updated_at = now()
     WHERE id = $1 RETURNING *`,
    [userId]
  );
  if (!rows[0]) throw new HttpError(404, 'User not found');
  await recordAudit(null, { adminId, action: 'user.restore', resourceType: 'user', resourceId: userId, before, after: rows[0], ip });
  return rows[0];
}

export async function upsertInternalNote(adminId, resourceType, resourceId, note) {
  const { rows } = await query(
    `INSERT INTO admin_internal_notes (admin_id, resource_type, resource_id, note)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (resource_type, resource_id) DO UPDATE SET note = EXCLUDED.note, admin_id = EXCLUDED.admin_id, updated_at = now()
     RETURNING *`,
    [adminId, resourceType, resourceId, note]
  );
  return rows[0];
}

// ── Vendors ──────────────────────────────────────────────────────

export async function getVendors({ page = 1, limit = 20, status, q } = {}) {
  const offset = (page - 1) * limit;
  const params = [];
  let where = '1=1';
  if (status) { params.push(status); where += ` AND v.status = $${params.length}`; }
  if (q) { params.push(`%${q}%`); where += ` AND (v.business_name ILIKE $${params.length} OR u.name ILIKE $${params.length})`; }
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT v.*, u.name AS owner_name, u.email, u.phone
     FROM vendors v JOIN users u ON u.id = v.user_id
     WHERE ${where} ORDER BY v.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { items: rows, meta: { page, limit } };
}

export async function getVendor(vendorId) {
  const { rows } = await query(
    `SELECT v.*, u.name AS owner_name, u.email, u.phone
     FROM vendors v JOIN users u ON u.id = v.user_id WHERE v.id = $1`,
    [vendorId]
  );
  if (!rows[0]) throw new HttpError(404, 'Vendor not found');
  const [history, note, productCount, orderStats] = await Promise.all([
    query('SELECT h.*, u.name AS admin_name FROM vendor_approval_history h LEFT JOIN users u ON u.id = h.admin_id WHERE vendor_id = $1 ORDER BY created_at DESC', [vendorId]),
    query('SELECT note FROM admin_internal_notes WHERE resource_type = $1 AND resource_id = $2', ['vendor', vendorId]),
    query('SELECT count(*)::int AS count FROM products WHERE vendor_id = $1 AND deleted_at IS NULL', [vendorId]),
    query(`SELECT count(*)::int AS orders, coalesce(sum(total_etb) FILTER (WHERE status != 'cancelled'), 0) AS revenue FROM orders WHERE vendor_id = $1`, [vendorId])
  ]);
  return {
    ...rows[0],
    approvalHistory: history.rows,
    internalNote: note.rows[0]?.note || null,
    productCount: productCount.rows[0].count,
    orderCount: orderStats.rows[0].orders,
    revenue: Number(orderStats.rows[0].revenue)
  };
}

export async function updateVendorStatus(adminId, vendorId, status, { reason, note, ip } = {}) {
  const before = await getVendor(vendorId);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('UPDATE vendors SET status = $1 WHERE id = $2 RETURNING *', [status, vendorId]);
    if (!rows[0]) throw new HttpError(404, 'Vendor not found');
    await client.query(
      'INSERT INTO vendor_approval_history (vendor_id, admin_id, from_status, to_status, reason) VALUES ($1, $2, $3, $4, $5)',
      [vendorId, adminId, before.status, status, reason]
    );
    if (note) {
      await client.query(
        `INSERT INTO admin_internal_notes (admin_id, resource_type, resource_id, note)
         VALUES ($1, 'vendor', $2, $3) ON CONFLICT (resource_type, resource_id) DO UPDATE SET note = EXCLUDED.note`,
        [adminId, vendorId, note]
      );
    }
    await recordAudit(client, { adminId, action: 'vendor.status', resourceType: 'vendor', resourceId: vendorId, before: { status: before.status }, after: { status }, reason, ip });
    await client.query('COMMIT');

    if (status === 'approved') {
      await publishDomainEvent(DomainEvents.VENDOR_APPROVED, {
        vendorId,
        vendorUserId: before.user_id,
        storeName: before.business_name
      }, { idempotencyKey: `vendor.approved:${vendorId}` });
    } else if (status === 'rejected' || status === 'suspended') {
      await publishDomainEvent(DomainEvents.VENDOR_SUSPENDED, {
        vendorId,
        vendorUserId: before.user_id,
        reason
      }, { idempotencyKey: `vendor.suspended:${vendorId}:${status}` });
    }

    return rows[0];
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// ── Products ─────────────────────────────────────────────────────

export async function getProducts({ page = 1, limit = 20, q, moderationStatus, vendorId } = {}) {
  const offset = (page - 1) * limit;
  const params = [];
  let where = 'p.deleted_at IS NULL';
  if (moderationStatus) { params.push(moderationStatus); where += ` AND p.moderation_status = $${params.length}`; }
  if (vendorId) { params.push(vendorId); where += ` AND p.vendor_id = $${params.length}`; }
  if (q) { params.push(`%${q}%`); where += ` AND (p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`; }
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT p.*, v.business_name, c.name AS category_name
     FROM products p JOIN vendors v ON v.id = p.vendor_id LEFT JOIN categories c ON c.id = p.category_id
     WHERE ${where} ORDER BY p.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { items: rows, meta: { page, limit } };
}

export async function moderateProduct(adminId, productId, action, { note, ip } = {}) {
  const map = {
    approve: { moderation_status: 'approved', is_active: true },
    hide: { moderation_status: 'hidden', is_active: false },
    restore: { moderation_status: 'approved', is_active: true },
    feature: { is_featured: true },
    reject: { moderation_status: 'rejected', is_active: false }
  };
  const changes = map[action];
  if (!changes) throw new HttpError(422, 'Invalid moderation action');

  const before = await query('SELECT * FROM products WHERE id = $1', [productId]);
  if (!before.rows[0]) throw new HttpError(404, 'Product not found');

  const sets = Object.keys(changes).map((k, i) => `${k} = $${i + 2}`).join(', ');
  const vals = [productId, ...Object.values(changes)];
  const { rows } = await query(
    `UPDATE products SET ${sets}, moderation_note = $${vals.length + 1}, moderated_at = now(), moderated_by = $${vals.length + 2}, updated_at = now()
     WHERE id = $1 RETURNING *`,
    [...vals, note || null, adminId]
  );
  await recordAudit(null, { adminId, action: `product.${action}`, resourceType: 'product', resourceId: productId, before: before.rows[0], after: rows[0], reason: note, ip });
  return rows[0];
}

export async function bulkModerateProducts(adminId, productIds, action, { note, ip } = {}) {
  const results = [];
  for (const id of productIds) {
    results.push(await moderateProduct(adminId, id, action, { note, ip }));
  }
  return results;
}

// ── Orders ───────────────────────────────────────────────────────

export async function getOrders({ page = 1, limit = 20, status, q, vendorId, customerId } = {}) {
  const offset = (page - 1) * limit;
  const params = [];
  let where = '1=1';
  if (status) { params.push(status); where += ` AND o.status = $${params.length}`; }
  if (vendorId) { params.push(vendorId); where += ` AND o.vendor_id = $${params.length}`; }
  if (customerId) { params.push(customerId); where += ` AND o.customer_id = $${params.length}`; }
  if (q) { params.push(`%${q}%`); where += ` AND (o.order_number ILIKE $${params.length} OR u.name ILIKE $${params.length})`; }
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT o.*, u.name AS customer_name, v.business_name AS vendor_name
     FROM orders o
     JOIN users u ON u.id = o.customer_id
     JOIN vendors v ON v.id = o.vendor_id
     WHERE ${where} ORDER BY o.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { items: rows, meta: { page, limit } };
}

export async function getOrder(orderId) {
  const { rows } = await query(
    `SELECT o.*, u.name AS customer_name, u.phone AS customer_phone, v.business_name AS vendor_name
     FROM orders o JOIN users u ON u.id = o.customer_id JOIN vendors v ON v.id = o.vendor_id WHERE o.id = $1`,
    [orderId]
  );
  if (!rows[0]) throw new HttpError(404, 'Order not found');
  const [items, timeline] = await Promise.all([
    query('SELECT * FROM order_items WHERE order_id = $1', [orderId]),
    query('SELECT * FROM order_status_events WHERE order_id = $1 ORDER BY created_at', [orderId])
  ]);
  return { ...rows[0], items: items.rows, timeline: timeline.rows };
}

// ── Categories ───────────────────────────────────────────────────

export async function getCategories() {
  const { rows } = await query('SELECT * FROM categories ORDER BY sort_order, name');
  return rows;
}

export async function createCategory(adminId, payload, ip) {
  const slug = payload.slug || payload.name.toLowerCase().replace(/\s+/g, '-');
  const { rows } = await query(
    `INSERT INTO categories (name, slug, parent_id, description, icon_url, image_url, seo_title, seo_description, sort_order, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [payload.name, slug, payload.parentId || null, payload.description, payload.iconUrl, payload.imageUrl, payload.seoTitle, payload.seoDescription, payload.sortOrder ?? 0, payload.isActive ?? true]
  );
  await recordAudit(null, { adminId, action: 'category.create', resourceType: 'category', resourceId: rows[0].id, after: rows[0], ip });
  return rows[0];
}

export async function updateCategory(adminId, categoryId, payload, ip) {
  const before = await query('SELECT * FROM categories WHERE id = $1', [categoryId]);
  if (!before.rows[0]) throw new HttpError(404, 'Category not found');
  const { rows } = await query(
    `UPDATE categories SET
       name = COALESCE($2, name), slug = COALESCE($3, slug), parent_id = COALESCE($4, parent_id),
       description = COALESCE($5, description), icon_url = COALESCE($6, icon_url), image_url = COALESCE($7, image_url),
       seo_title = COALESCE($8, seo_title), seo_description = COALESCE($9, seo_description),
       sort_order = COALESCE($10, sort_order), is_active = COALESCE($11, is_active)
     WHERE id = $1 RETURNING *`,
    [categoryId, payload.name, payload.slug, payload.parentId, payload.description, payload.iconUrl, payload.imageUrl, payload.seoTitle, payload.seoDescription, payload.sortOrder, payload.isActive]
  );
  await recordAudit(null, { adminId, action: 'category.update', resourceType: 'category', resourceId: categoryId, before: before.rows[0], after: rows[0], ip });
  return rows[0];
}

export async function deleteCategory(adminId, categoryId, ip) {
  const before = await query('SELECT * FROM categories WHERE id = $1', [categoryId]);
  if (!before.rows[0]) throw new HttpError(404, 'Category not found');
  await query('DELETE FROM categories WHERE id = $1', [categoryId]);
  await recordAudit(null, { adminId, action: 'category.delete', resourceType: 'category', resourceId: categoryId, before: before.rows[0], ip });
}

// ── Coupons (marketplace) ─────────────────────────────────────────

export async function getMarketplaceCoupons() {
  const { rows } = await query('SELECT * FROM marketplace_coupons ORDER BY created_at DESC');
  return rows;
}

export async function createMarketplaceCoupon(adminId, payload, ip) {
  const { rows } = await query(
    `INSERT INTO marketplace_coupons (code, discount_type, discount_value, min_purchase_etb, max_discount_etb, usage_limit, per_customer_limit, vendor_eligibility, eligible_vendor_ids, expires_at, is_active, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
    [payload.code.toUpperCase(), payload.discountType, payload.discountValue, payload.minPurchaseEtb ?? 0, payload.maxDiscountEtb, payload.usageLimit, payload.perCustomerLimit ?? 1, payload.vendorEligibility ?? 'all', payload.eligibleVendorIds || [], payload.expiresAt, payload.isActive ?? true, adminId]
  );
  await recordAudit(null, { adminId, action: 'coupon.create', resourceType: 'marketplace_coupon', resourceId: rows[0].id, after: rows[0], ip });
  return rows[0];
}

export async function updateMarketplaceCoupon(adminId, couponId, payload, ip) {
  const before = await query('SELECT * FROM marketplace_coupons WHERE id = $1', [couponId]);
  if (!before.rows[0]) throw new HttpError(404, 'Coupon not found');
  const { rows } = await query(
    `UPDATE marketplace_coupons SET
       discount_type = COALESCE($2, discount_type), discount_value = COALESCE($3, discount_value),
       min_purchase_etb = COALESCE($4, min_purchase_etb), max_discount_etb = COALESCE($5, max_discount_etb),
       usage_limit = COALESCE($6, usage_limit), per_customer_limit = COALESCE($7, per_customer_limit),
       vendor_eligibility = COALESCE($8, vendor_eligibility), expires_at = COALESCE($9, expires_at),
       is_active = COALESCE($10, is_active), updated_at = now()
     WHERE id = $1 RETURNING *`,
    [couponId, payload.discountType, payload.discountValue, payload.minPurchaseEtb, payload.maxDiscountEtb, payload.usageLimit, payload.perCustomerLimit, payload.vendorEligibility, payload.expiresAt, payload.isActive]
  );
  await recordAudit(null, { adminId, action: 'coupon.update', resourceType: 'marketplace_coupon', resourceId: couponId, before: before.rows[0], after: rows[0], ip });
  return rows[0];
}

export async function getCouponUsageReport(couponId) {
  const { rows } = await query(
    `SELECT cu.*, u.name AS customer_name, o.order_number
     FROM marketplace_coupon_usages cu
     LEFT JOIN users u ON u.id = cu.customer_id
     LEFT JOIN orders o ON o.id = cu.order_id
     WHERE cu.coupon_id = $1 ORDER BY cu.used_at DESC`,
    [couponId]
  );
  return rows;
}

// ── Reviews ─────────────────────────────────────────────────────

export async function getReviews({ page = 1, limit = 20, rating, reportedOnly } = {}) {
  const offset = (page - 1) * limit;
  const params = [];
  let where = '1=1';
  if (rating) { params.push(rating); where += ` AND r.rating = $${params.length}`; }
  if (reportedOnly) where += ' AND r.is_reported = true';
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT r.*, p.name AS product_name, u.name AS author_name, v.business_name AS vendor_name
     FROM reviews r JOIN products p ON p.id = r.product_id JOIN users u ON u.id = r.user_id JOIN vendors v ON v.id = p.vendor_id
     WHERE ${where} ORDER BY r.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { items: rows, meta: { page, limit } };
}

export async function moderateReview(adminId, reviewId, action, ip) {
  const before = await query('SELECT * FROM reviews WHERE id = $1', [reviewId]);
  if (!before.rows[0]) throw new HttpError(404, 'Review not found');
  if (action === 'delete') {
    await query('DELETE FROM reviews WHERE id = $1', [reviewId]);
    await recordAudit(null, { adminId, action: 'review.delete', resourceType: 'review', resourceId: reviewId, before: before.rows[0], ip });
    return { deleted: true };
  }
  const hidden = action === 'hide';
  const { rows } = await query(
    `UPDATE reviews SET is_hidden = $2, is_reported = false WHERE id = $1 RETURNING *`,
    [reviewId, hidden]
  );
  await recordAudit(null, { adminId, action: `review.${action}`, resourceType: 'review', resourceId: reviewId, before: before.rows[0], after: rows[0], ip });
  return rows[0];
}

// ── Support ──────────────────────────────────────────────────────

export async function getSupportTickets({ page = 1, limit = 20, status, priority } = {}) {
  const offset = (page - 1) * limit;
  const params = [];
  let where = '1=1';
  if (status) { params.push(status); where += ` AND status = $${params.length}`; }
  if (priority) { params.push(priority); where += ` AND priority = $${params.length}`; }
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT t.*, u.name AS requester_name, a.name AS assignee_name
     FROM support_tickets t
     LEFT JOIN users u ON u.id = t.requester_id
     LEFT JOIN users a ON a.id = t.assigned_to
     WHERE ${where} ORDER BY t.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { items: rows, meta: { page, limit } };
}

export async function getSupportTicket(ticketId) {
  const { rows } = await query(
    `SELECT t.*, u.name AS requester_name FROM support_tickets t LEFT JOIN users u ON u.id = t.requester_id WHERE t.id = $1`,
    [ticketId]
  );
  if (!rows[0]) throw new HttpError(404, 'Ticket not found');
  const messages = await query(
    `SELECT m.*, u.name AS author_name FROM support_ticket_messages m LEFT JOIN users u ON u.id = m.author_id WHERE ticket_id = $1 ORDER BY created_at`,
    [ticketId]
  );
  return { ...rows[0], messages: messages.rows };
}

export async function createSupportTicket(adminId, payload, ip) {
  const ticketNumber = await nextNumber('TKT', 'support_tickets', 'ticket_number');
  const { rows } = await query(
    `INSERT INTO support_tickets (ticket_number, subject, description, status, priority, category, requester_id, requester_email, assigned_to)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [ticketNumber, payload.subject, payload.description, payload.status || 'open', payload.priority || 'normal', payload.category || 'general', payload.requesterId, payload.requesterEmail, payload.assignedTo]
  );
  await recordAudit(null, { adminId, action: 'ticket.create', resourceType: 'support_ticket', resourceId: rows[0].id, after: rows[0], ip });
  return rows[0];
}

export async function updateSupportTicket(adminId, ticketId, payload, ip) {
  const before = await getSupportTicket(ticketId);
  const { rows } = await query(
    `UPDATE support_tickets SET
       status = COALESCE($2, status), priority = COALESCE($3, priority), assigned_to = COALESCE($4, assigned_to),
       resolved_at = CASE WHEN $2 IN ('resolved', 'closed') THEN now() ELSE resolved_at END, updated_at = now()
     WHERE id = $1 RETURNING *`,
    [ticketId, payload.status, payload.priority, payload.assignedTo]
  );
  if (payload.message) {
    await query(
      'INSERT INTO support_ticket_messages (ticket_id, author_id, message, is_internal) VALUES ($1, $2, $3, $4)',
      [ticketId, adminId, payload.message, payload.isInternal ?? false]
    );
  }
  await recordAudit(null, { adminId, action: 'ticket.update', resourceType: 'support_ticket', resourceId: ticketId, before, after: rows[0], ip });
  return rows[0];
}

// ── Disputes ─────────────────────────────────────────────────────

export async function getDisputes({ page = 1, limit = 20, status, type } = {}) {
  const offset = (page - 1) * limit;
  const params = [];
  let where = '1=1';
  if (status) { params.push(status); where += ` AND d.status = $${params.length}`; }
  if (type) { params.push(type); where += ` AND d.type = $${params.length}`; }
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT d.*, u.name AS customer_name, v.business_name AS vendor_name
     FROM disputes d
     LEFT JOIN users u ON u.id = d.customer_id
     LEFT JOIN vendors v ON v.id = d.vendor_id
     WHERE ${where} ORDER BY d.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { items: rows, meta: { page, limit } };
}

export async function getDispute(disputeId) {
  const { rows } = await query(
    `SELECT d.*, u.name AS customer_name, v.business_name AS vendor_name, o.order_number
     FROM disputes d
     LEFT JOIN users u ON u.id = d.customer_id
     LEFT JOIN vendors v ON v.id = d.vendor_id
     LEFT JOIN orders o ON o.id = d.order_id
     WHERE d.id = $1`,
    [disputeId]
  );
  if (!rows[0]) throw new HttpError(404, 'Dispute not found');
  const comments = await query(
    `SELECT c.*, u.name AS admin_name FROM dispute_comments c JOIN users u ON u.id = c.admin_id WHERE dispute_id = $1 ORDER BY created_at`,
    [disputeId]
  );
  return { ...rows[0], comments: comments.rows };
}

export async function createDispute(adminId, payload, ip) {
  const disputeNumber = await nextNumber('DSP', 'disputes', 'dispute_number');
  const { rows } = await query(
    `INSERT INTO disputes (dispute_number, order_id, customer_id, vendor_id, type, subject, description, evidence, assigned_to)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [disputeNumber, payload.orderId, payload.customerId, payload.vendorId, payload.type, payload.subject, payload.description, JSON.stringify(payload.evidence || []), payload.assignedTo]
  );
  await recordAudit(null, { adminId, action: 'dispute.create', resourceType: 'dispute', resourceId: rows[0].id, after: rows[0], ip });
  return rows[0];
}

export async function resolveDispute(adminId, disputeId, { resolution, refundAmountEtb, comment, ip } = {}) {
  const before = await getDispute(disputeId);
  const { rows } = await query(
    `UPDATE disputes SET status = 'resolved', resolution = $2, refund_amount_etb = $3, resolved_at = now(), updated_at = now() WHERE id = $1 RETURNING *`,
    [disputeId, resolution, refundAmountEtb]
  );
  if (comment) {
    await query('INSERT INTO dispute_comments (dispute_id, admin_id, comment, is_internal) VALUES ($1, $2, $3, true)', [disputeId, adminId, comment]);
  }
  await recordAudit(null, { adminId, action: 'dispute.resolve', resourceType: 'dispute', resourceId: disputeId, before, after: rows[0], reason: resolution, ip });
  return rows[0];
}

// ── Reports ──────────────────────────────────────────────────────

export async function getReport(type, { from, to } = {}) {
  const dateFilter = from && to
    ? `created_at >= '${from}'::date AND created_at < ('${to}'::date + interval '1 day')`
    : `created_at >= date_trunc('month', now())`;

  const reports = {
    sales: `SELECT date_trunc('day', created_at)::date AS day, count(*)::int AS orders, coalesce(sum(total_etb) FILTER (WHERE status != 'cancelled'), 0) AS revenue FROM orders WHERE ${dateFilter} GROUP BY day ORDER BY day`,
    revenue: `SELECT coalesce(sum(total_etb) FILTER (WHERE status != 'cancelled'), 0) AS gmv, count(*)::int AS orders FROM orders WHERE ${dateFilter}`,
    orders: `SELECT status, count(*)::int AS count FROM orders WHERE ${dateFilter} GROUP BY status`,
    customers: `SELECT count(DISTINCT customer_id)::int AS new_customers FROM orders WHERE ${dateFilter}`,
    vendors: `SELECT status, count(*)::int AS count FROM vendors GROUP BY status`,
    products: `SELECT count(*)::int AS active, count(*) FILTER (WHERE moderation_status = 'pending')::int AS pending FROM products WHERE deleted_at IS NULL`,
    inventory: `SELECT count(*)::int AS low_stock FROM products WHERE stock <= low_stock_threshold AND is_active = true AND deleted_at IS NULL`,
    coupons: `SELECT count(*)::int AS active FROM marketplace_coupons WHERE is_active = true`,
    payments: `SELECT payment_method, payment_status, count(*)::int AS count, coalesce(sum(total_etb), 0) AS total FROM orders WHERE ${dateFilter} GROUP BY payment_method, payment_status`
  };

  const sql = reports[type];
  if (!sql) throw new HttpError(422, 'Unknown report type');
  const { rows } = await query(sql);
  return { type, rows, generatedAt: new Date().toISOString() };
}

export function exportReportCsv(report) {
  if (!report.rows?.length) return 'No data';
  const headers = Object.keys(report.rows[0]);
  const lines = [headers.join(',')];
  for (const row of report.rows) {
    lines.push(headers.map((h) => JSON.stringify(row[h] ?? '')).join(','));
  }
  return lines.join('\n');
}

// ── Analytics ────────────────────────────────────────────────────

export async function getAnalytics({ period = 'month', from, to } = {}) {
  const periodMap = {
    today: "created_at >= date_trunc('day', now())",
    week: "created_at >= date_trunc('week', now())",
    month: "created_at >= date_trunc('month', now())",
    quarter: "created_at >= date_trunc('quarter', now())",
    year: "created_at >= date_trunc('year', now())"
  };
  let dateFilter = periodMap[period] || periodMap.month;
  if (from && to) dateFilter = `created_at >= '${from}'::date AND created_at < ('${to}'::date + interval '1 day')`;

  const [summary, topVendors, topCategories, growth] = await Promise.all([
    query(
      `SELECT
         coalesce(sum(total_etb) FILTER (WHERE status != 'cancelled'), 0) AS gmv,
         count(*)::int AS orders,
         count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
         coalesce(avg(total_etb) FILTER (WHERE status != 'cancelled'), 0) AS aov,
         count(DISTINCT customer_id)::int AS unique_customers
       FROM orders WHERE ${dateFilter}`
    ),
    query(
      `SELECT v.business_name, count(o.id)::int AS orders, coalesce(sum(o.total_etb) FILTER (WHERE o.status != 'cancelled'), 0) AS revenue
       FROM orders o JOIN vendors v ON v.id = o.vendor_id WHERE ${dateFilter.replace(/created_at/g, 'o.created_at')}
       GROUP BY v.business_name ORDER BY revenue DESC LIMIT 10`
    ),
    query(
      `SELECT c.name AS category, sum(oi.unit_price_etb * oi.quantity) AS revenue
       FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN products p ON p.id = oi.product_id
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE o.status != 'cancelled' AND ${dateFilter.replace(/created_at/g, 'o.created_at')}
       GROUP BY c.name ORDER BY revenue DESC LIMIT 10`
    ),
    query(
      `SELECT date_trunc('week', created_at)::date AS week, count(DISTINCT customer_id)::int AS customers
       FROM orders WHERE ${dateFilter} GROUP BY week ORDER BY week`
    )
  ]);

  const s = summary.rows[0];
  const totalOrders = s.orders || 0;
  return {
    period,
    gmv: Number(s.gmv),
    revenue: Number(s.gmv),
    orders: totalOrders,
    aov: Number(s.aov),
    cancellationRate: totalOrders ? Math.round((s.cancelled / totalOrders) * 100) : 0,
    conversionRate: 0,
    retentionRate: 0,
    uniqueCustomers: s.unique_customers,
    topVendors: topVendors.rows.map((r) => ({ ...r, revenue: Number(r.revenue) })),
    topCategories: topCategories.rows.map((r) => ({ ...r, revenue: Number(r.revenue) })),
    customerGrowth: growth.rows
  };
}

// ── Payments ─────────────────────────────────────────────────────

export async function getPayments({ page = 1, limit = 20, status } = {}) {
  const offset = (page - 1) * limit;
  const params = [];
  let where = '1=1';
  if (status) { params.push(status); where += ` AND o.payment_status = $${params.length}`; }
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT o.id, o.order_number, o.payment_method, o.payment_status, o.total_etb, o.created_at, u.name AS customer_name, v.business_name AS vendor_name
     FROM orders o JOIN users u ON u.id = o.customer_id JOIN vendors v ON v.id = o.vendor_id
     WHERE ${where} ORDER BY o.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { items: rows, meta: { page, limit } };
}

// ── Settings ─────────────────────────────────────────────────────

export async function getSettings() {
  const { rows } = await query('SELECT key, value, updated_at FROM platform_settings ORDER BY key');
  return Object.fromEntries(rows.map((r) => [r.key, { value: r.value, updatedAt: r.updated_at }]));
}

export async function updateSettings(adminId, updates, ip) {
  const results = {};
  for (const [key, value] of Object.entries(updates)) {
    const before = await query('SELECT value FROM platform_settings WHERE key = $1', [key]);
    const { rows } = await query(
      `INSERT INTO platform_settings (key, value, updated_by) VALUES ($1, $2, $3)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()
       RETURNING *`,
      [key, JSON.stringify(value), adminId]
    );
    results[key] = rows[0].value;
    await recordAudit(null, { adminId, action: 'settings.update', resourceType: 'platform_settings', resourceId: key, before: before.rows[0]?.value, after: value, ip });
  }
  return results;
}

// ── Audit ────────────────────────────────────────────────────────

export async function getAuditLogs({ page = 1, limit = 50, q, action, adminId } = {}) {
  const offset = (page - 1) * limit;
  const params = [];
  let where = '1=1';
  if (action) { params.push(action); where += ` AND al.action = $${params.length}`; }
  if (adminId) { params.push(adminId); where += ` AND al.admin_id = $${params.length}`; }
  if (q) { params.push(`%${q}%`); where += ` AND (al.action ILIKE $${params.length} OR al.resource_type ILIKE $${params.length})`; }
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT al.*, u.name AS admin_name, u.email AS admin_email
     FROM audit_logs al JOIN users u ON u.id = al.admin_id
     WHERE ${where} ORDER BY al.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { items: rows, meta: { page, limit } };
}

// ── Notifications ────────────────────────────────────────────────

export async function broadcastNotification(adminId, { title, message, audience }, ip) {
  const { rows } = await query(
    'INSERT INTO admin_broadcasts (title, message, audience, sent_by) VALUES ($1, $2, $3, $4) RETURNING *',
    [title, message, audience, adminId]
  );
  let roleFilter = '';
  if (audience === 'vendors') roleFilter = "role = 'vendor'";
  else if (audience === 'customers') roleFilter = "role = 'customer'";
  else if (audience === 'admins') roleFilter = "role = 'admin'";
  const users = await query(`SELECT id FROM users WHERE ${roleFilter || '1=1'}`);
  for (const u of users.rows) {
    await createNotification({
      userId: u.id,
      title,
      message,
      category: audience === 'customers' ? 'marketing' : 'system',
      eventType: 'admin.broadcast',
      channels: ['in_app', 'email'],
      idempotencyKey: `admin.broadcast:${rows[0].id}:${u.id}`
    });
  }
  await recordAudit(null, { adminId, action: 'notification.broadcast', resourceType: 'broadcast', resourceId: rows[0].id, after: rows[0], ip });
  return { ...rows[0], recipientCount: users.rows.length };
}

export async function getAdminNotifications(userId, options = {}) {
  const { listNotifications } = await import('./notificationService.js');
  return listNotifications(userId, options);
}

// ── Inventory & Delivery (read-only admin views) ─────────────────

export async function getInventoryOverview({ page = 1, limit = 50, lowStockOnly } = {}) {
  const offset = (page - 1) * limit;
  let where = 'p.deleted_at IS NULL';
  if (lowStockOnly) where += ' AND p.stock <= p.low_stock_threshold';
  const { rows } = await query(
    `SELECT p.id, p.name, p.sku, p.stock, p.reserved_stock, GREATEST(p.stock - p.reserved_stock, 0) AS available_stock,
            p.low_stock_threshold, v.business_name
     FROM products p JOIN vendors v ON v.id = p.vendor_id
     WHERE ${where} ORDER BY p.stock ASC LIMIT $1 OFFSET $2`,
    [limit, offset]
  );
  return { items: rows, meta: { page, limit } };
}

export async function getDeliveryZonesOverview() {
  const { rows } = await query(
    `SELECT dz.*, v.business_name FROM delivery_zones dz JOIN vendors v ON v.id = dz.vendor_id ORDER BY v.business_name, dz.city`
  );
  return rows;
}

// ── Platform Health ──────────────────────────────────────────────

export async function getPlatformHealth() {
  const start = Date.now();
  let dbStatus = 'healthy';
  try {
    await query('SELECT 1');
  } catch {
    dbStatus = 'unhealthy';
  }
  const dbLatencyMs = Date.now() - start;

  const [orders, errors, storage] = await Promise.all([
    query("SELECT count(*)::int AS pending FROM orders WHERE status IN ('pending','confirmed')"),
    query("SELECT count(*)::int AS recent_errors FROM audit_logs WHERE action LIKE '%.error' AND created_at >= now() - interval '1 hour'").catch(() => ({ rows: [{ recent_errors: 0 }] })),
    query('SELECT count(*)::int AS products FROM products').catch(() => ({ rows: [{ products: 0 }] }))
  ]);

  return {
    database: { status: dbStatus, latencyMs: dbLatencyMs },
    api: { status: 'healthy', uptime: process.uptime() },
    storage: { productRecords: storage.rows[0].products },
    backgroundJobs: { status: 'idle', queueDepth: 0 },
    metrics: {
      pendingOrders: orders.rows[0].pending,
      errorRate: errors.rows[0].recent_errors,
      responseTimeMs: dbLatencyMs
    }
  };
}

// ── Customers (admin view) ───────────────────────────────────────

export async function getCustomers({ page = 1, limit = 20, q } = {}) {
  const offset = (page - 1) * limit;
  const params = [];
  let where = "u.role = 'customer'";
  if (q) { params.push(`%${q}%`); where += ` AND (u.name ILIKE $${params.length} OR u.email ILIKE $${params.length})`; }
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, u.phone, u.is_suspended, u.created_at,
            count(o.id)::int AS order_count,
            coalesce(sum(o.total_etb) FILTER (WHERE o.status != 'cancelled'), 0) AS total_spent,
            max(o.created_at) AS last_order_at
     FROM users u LEFT JOIN orders o ON o.customer_id = u.id
     WHERE ${where}
     GROUP BY u.id ORDER BY u.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { items: rows.map((r) => ({ ...r, total_spent: Number(r.total_spent) })), meta: { page, limit } };
}

export async function getCustomerActivity(customerId) {
  const orders = await query(
    `SELECT o.id, o.order_number, o.status, o.total_etb, o.created_at, v.business_name
     FROM orders o JOIN vendors v ON v.id = o.vendor_id WHERE o.customer_id = $1 ORDER BY o.created_at DESC LIMIT 20`,
    [customerId]
  );
  return { orders: orders.rows };
}
