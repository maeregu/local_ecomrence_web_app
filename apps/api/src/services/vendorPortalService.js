import slugify from 'slugify';
import { pool, query } from '../db/index.js';
import { HttpError } from '../utils/http.js';
import { publishDomainEvent, DomainEvents } from './eventBus.js';
import { publishOrderStatusEvent, publishVendorLowStockEvent } from './notifications/orderEvents.js';
import { createNotification } from './notificationService.js';

const MAX_PRODUCT_IMAGES = 8;

const VENDOR_ORDER_TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['packed', 'cancelled'],
  packed: ['shipped'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: []
};

function assertValidOrderTransition(currentStatus, nextStatus) {
  const allowed = VENDOR_ORDER_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(nextStatus)) {
    throw new HttpError(422, `Cannot change order from "${currentStatus}" to "${nextStatus}"`);
  }
}

export async function getVendorByUserId(userId) {
  const { rows } = await query('SELECT * FROM vendors WHERE user_id = $1', [userId]);
  if (!rows[0]) throw new HttpError(404, 'Vendor profile not found');
  return rows[0];
}

export async function assertProductOwnership(vendorId, productId) {
  const { rows } = await query(
    'SELECT * FROM products WHERE id = $1 AND vendor_id = $2',
    [productId, vendorId]
  );
  if (!rows[0]) throw new HttpError(404, 'Product not found');
  return rows[0];
}

export async function assertOrderOwnership(vendorId, orderId) {
  const { rows } = await query(
    `SELECT o.*, u.name AS customer_name, u.phone AS customer_phone
     FROM orders o
     JOIN users u ON u.id = o.customer_id
     WHERE o.id = $1 AND o.vendor_id = $2`,
    [orderId, vendorId]
  );
  if (!rows[0]) throw new HttpError(404, 'Order not found');
  return rows[0];
}

async function recordInventoryChange(client, { productId, vendorId, changeType, before, change, after, reason, userId }) {
  await client.query(
    `INSERT INTO inventory_history (product_id, vendor_id, change_type, quantity_before, quantity_change, quantity_after, reason, changed_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [productId, vendorId, changeType, before, change, after, reason, userId]
  );
}

export async function notifyVendor(userId, message, type = 'system') {
  await createNotification({
    userId,
    title: 'Vendor update',
    message,
    category: 'system',
    notificationType: type,
    channels: ['in_app']
  });
}

export async function getDashboard(vendorId, userId) {
  const [sales, orders, products, reviews, notifications, customers, bestSellers] = await Promise.all([
    query(
      `SELECT
         coalesce(sum(total_etb) FILTER (WHERE created_at >= date_trunc('day', now()) AND status != 'cancelled'), 0) AS today_sales,
         coalesce(sum(total_etb) FILTER (WHERE created_at >= date_trunc('week', now()) AND status != 'cancelled'), 0) AS weekly_sales,
         coalesce(sum(total_etb) FILTER (WHERE created_at >= date_trunc('month', now()) AND status != 'cancelled'), 0) AS monthly_sales,
         coalesce(sum(total_etb) FILTER (WHERE status != 'cancelled'), 0) AS total_revenue
       FROM orders WHERE vendor_id = $1`,
      [vendorId]
    ),
    query(
      `SELECT
         count(*) FILTER (WHERE status IN ('pending','confirmed','packed','shipped'))::int AS pending_orders,
         count(*) FILTER (WHERE status = 'delivered')::int AS completed_orders,
         count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_orders
       FROM orders WHERE vendor_id = $1`,
      [vendorId]
    ),
    query(
      `SELECT id, name, stock, reserved_stock, low_stock_threshold, sku
       FROM products
       WHERE vendor_id = $1 AND deleted_at IS NULL AND is_active = true
         AND stock <= low_stock_threshold
       ORDER BY stock ASC LIMIT 10`,
      [vendorId]
    ),
    query(
      `SELECT r.id, r.rating, r.comment, r.created_at, p.name AS product_name, u.name AS author_name
       FROM reviews r
       JOIN products p ON p.id = r.product_id
       JOIN users u ON u.id = r.user_id
       WHERE p.vendor_id = $1
       ORDER BY r.created_at DESC LIMIT 5`,
      [vendorId]
    ),
    query(
      `SELECT id, message, notification_type, is_read, created_at
       FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 5`,
      [userId]
    ),
    query(
      `SELECT o.customer_id, u.name AS customer_name, count(*)::int AS order_count,
              coalesce(sum(o.total_etb) FILTER (WHERE o.status != 'cancelled'), 0) AS total_spent
       FROM orders o JOIN users u ON u.id = o.customer_id
       WHERE o.vendor_id = $1
       GROUP BY o.customer_id, u.name
       ORDER BY total_spent DESC LIMIT 5`,
      [vendorId]
    ),
    query(
      `SELECT oi.product_id, oi.name_snapshot AS name, sum(oi.quantity)::int AS units_sold,
              sum(oi.unit_price_etb * oi.quantity) AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.vendor_id = $1 AND o.status != 'cancelled'
       GROUP BY oi.product_id, oi.name_snapshot
       ORDER BY units_sold DESC LIMIT 5`,
      [vendorId]
    )
  ]);

  return {
    sales: {
      today: Number(sales.rows[0].today_sales),
      weekly: Number(sales.rows[0].weekly_sales),
      monthly: Number(sales.rows[0].monthly_sales),
      revenue: Number(sales.rows[0].total_revenue)
    },
    orders: orders.rows[0],
    lowStockAlerts: products.rows,
    recentReviews: reviews.rows,
    recentNotifications: notifications.rows,
    topCustomers: customers.rows,
    bestSellingProducts: bestSellers.rows.map((r) => ({
      ...r,
      revenue: Number(r.revenue)
    }))
  };
}

export async function getStore(vendorId) {
  const { rows } = await query('SELECT * FROM vendors WHERE id = $1', [vendorId]);
  return rows[0];
}

export async function updateStore(vendorId, payload) {
  const { rows } = await query(
    `UPDATE vendors SET
       business_name = COALESCE($2, business_name),
       description = COALESCE($3, description),
       kebele = COALESCE($4, kebele),
       address = COALESCE($5, address),
       logo_url = COALESCE($6, logo_url),
       banner_url = COALESCE($7, banner_url),
       business_phone = COALESCE($8, business_phone),
       business_email = COALESCE($9, business_email),
       working_hours = COALESCE($10, working_hours),
       social_links = COALESCE($11, social_links),
       registration_number = COALESCE($12, registration_number),
       tax_info = COALESCE($13, tax_info),
       updated_at = now()
     WHERE id = $1 RETURNING *`,
    [
      vendorId,
      payload.businessName,
      payload.description,
      payload.kebele,
      payload.address,
      payload.logoUrl,
      payload.bannerUrl,
      payload.businessPhone,
      payload.businessEmail,
      payload.workingHours ? JSON.stringify(payload.workingHours) : null,
      payload.socialLinks ? JSON.stringify(payload.socialLinks) : null,
      payload.registrationNumber,
      payload.taxInfo ? JSON.stringify(payload.taxInfo) : null
    ]
  );
  return rows[0];
}

export async function getProducts(vendorId, { page = 1, limit = 20, q, includeInactive = false } = {}) {
  const offset = (page - 1) * limit;
  const params = [vendorId];
  let where = 'p.vendor_id = $1 AND p.deleted_at IS NULL';
  if (!includeInactive) {
    where += ' AND p.is_active = true';
  }
  if (q) {
    params.push(`%${q}%`);
    where += ` AND (p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`;
  }
  params.push(limit, offset);

  const { rows } = await query(
    `SELECT p.*, c.name AS category_name,
       coalesce(json_agg(pi.* ORDER BY pi.sort_order) FILTER (WHERE pi.id IS NOT NULL), '[]') AS images
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN product_images pi ON pi.product_id = p.id
     WHERE ${where}
     GROUP BY p.id, c.name
     ORDER BY p.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  const count = await query(
    `SELECT count(*)::int AS total FROM products p WHERE vendor_id = $1 AND deleted_at IS NULL`,
    [vendorId]
  );
  return { items: rows, meta: { page, limit, total: count.rows[0].total } };
}

export async function getProduct(vendorId, productId) {
  const product = await assertProductOwnership(vendorId, productId);
  const images = await query(
    'SELECT * FROM product_images WHERE product_id = $1 ORDER BY sort_order',
    [productId]
  );
  const category = product.category_id
    ? await query('SELECT * FROM categories WHERE id = $1', [product.category_id])
    : { rows: [] };
  return { ...product, images: images.rows, category: category.rows[0] || null };
}

export async function createProduct(vendorId, userId, payload, imageUrls = []) {
  if (payload.sku) {
    const dup = await query(
      'SELECT id FROM products WHERE vendor_id = $1 AND sku = $2 AND deleted_at IS NULL',
      [vendorId, payload.sku]
    );
    if (dup.rows[0]) throw new HttpError(409, 'SKU already exists for this store');
  }
  if (imageUrls.length > MAX_PRODUCT_IMAGES) {
    throw new HttpError(422, `Maximum ${MAX_PRODUCT_IMAGES} images allowed`);
  }

  const slug = payload.seoSlug || `${slugify(payload.name, { lower: true, strict: true })}-${Date.now()}`;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO products (
         vendor_id, category_id, name, slug, seo_slug, description, price_etb, discount_price_etb,
         compare_price_etb, stock, reserved_stock, location, image_url, is_featured, sku, barcode,
         weight_kg, dimensions, tags, low_stock_threshold
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,0,$11,$12,$13,$14,$15,$16,$17,$18,$19)
       RETURNING *`,
      [
        vendorId,
        payload.categoryId,
        payload.name,
        slug,
        payload.seoSlug || slug,
        payload.description || '',
        payload.priceEtb,
        payload.discountPriceEtb || null,
        payload.comparePriceEtb || null,
        payload.stock ?? 0,
        payload.location || 'Mekelle',
        imageUrls[0] || payload.imageUrl || null,
        payload.isFeatured ?? false,
        payload.sku || null,
        payload.barcode || null,
        payload.weightKg || null,
        JSON.stringify(payload.dimensions || {}),
        payload.tags || [],
        payload.lowStockThreshold ?? 5
      ]
    );
    const product = rows[0];
    for (const [index, url] of imageUrls.entries()) {
      await client.query(
        'INSERT INTO product_images (product_id, image_url, sort_order) VALUES ($1, $2, $3)',
        [product.id, url, index]
      );
    }
    await recordInventoryChange(client, {
      productId: product.id,
      vendorId,
      changeType: 'initial',
      before: 0,
      change: product.stock,
      after: product.stock,
      reason: 'Product created',
      userId
    });
    await client.query('COMMIT');
    return getProduct(vendorId, product.id);
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') throw new HttpError(409, 'SKU or slug already exists');
    throw error;
  } finally {
    client.release();
  }
}

export async function updateProduct(vendorId, userId, productId, payload) {
  const existing = await assertProductOwnership(vendorId, productId);
  if (payload.priceEtb !== undefined && payload.priceEtb <= 0) {
    throw new HttpError(422, 'Price must be positive');
  }
  if (payload.stock !== undefined) {
    if (payload.stock < 0) throw new HttpError(422, 'Stock cannot be negative');
    if (payload.stock < existing.reserved_stock) {
      throw new HttpError(422, `Stock cannot be below reserved quantity (${existing.reserved_stock})`);
    }
  }
  if (payload.sku && payload.sku !== existing.sku) {
    const dup = await query(
      'SELECT id FROM products WHERE vendor_id = $1 AND sku = $2 AND id <> $3 AND deleted_at IS NULL',
      [vendorId, payload.sku, productId]
    );
    if (dup.rows[0]) throw new HttpError(409, 'SKU already exists for this store');
  }

  const { rows } = await query(
    `UPDATE products SET
       name = COALESCE($3, name),
       description = COALESCE($4, description),
       category_id = COALESCE($5, category_id),
       price_etb = COALESCE($6, price_etb),
       discount_price_etb = COALESCE($7, discount_price_etb),
       compare_price_etb = COALESCE($8, compare_price_etb),
       stock = COALESCE($9, stock),
       location = COALESCE($10, location),
       image_url = COALESCE($11, image_url),
       is_featured = COALESCE($12, is_featured),
       is_active = COALESCE($13, is_active),
       sku = COALESCE($14, sku),
       barcode = COALESCE($15, barcode),
       weight_kg = COALESCE($16, weight_kg),
       dimensions = COALESCE($17, dimensions),
       tags = COALESCE($18, tags),
       seo_slug = COALESCE($19, seo_slug),
       low_stock_threshold = COALESCE($20, low_stock_threshold),
       updated_at = now()
     WHERE id = $1 AND vendor_id = $2 RETURNING *`,
    [
      productId,
      vendorId,
      payload.name,
      payload.description,
      payload.categoryId,
      payload.priceEtb,
      payload.discountPriceEtb,
      payload.comparePriceEtb,
      payload.stock,
      payload.location,
      payload.imageUrl,
      payload.isFeatured,
      payload.isActive,
      payload.sku,
      payload.barcode,
      payload.weightKg,
      payload.dimensions ? JSON.stringify(payload.dimensions) : null,
      payload.tags,
      payload.seoSlug,
      payload.lowStockThreshold
    ]
  );

  if (payload.stock !== undefined && payload.stock !== existing.stock) {
    await query(
      `INSERT INTO inventory_history (product_id, vendor_id, change_type, quantity_before, quantity_change, quantity_after, reason, changed_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [productId, vendorId, 'adjustment', existing.stock, payload.stock - existing.stock, payload.stock, 'Manual product update', userId]
    );
  }
  return rows[0];
}

export async function deleteProduct(vendorId, productId) {
  await assertProductOwnership(vendorId, productId);
  await query(
    'UPDATE products SET is_active = false, deleted_at = now(), updated_at = now() WHERE id = $1 AND vendor_id = $2',
    [productId, vendorId]
  );
}

export async function restoreProduct(vendorId, productId) {
  await assertProductOwnership(vendorId, productId);
  const { rows } = await query(
    'UPDATE products SET is_active = true, deleted_at = NULL, updated_at = now() WHERE id = $1 AND vendor_id = $2 RETURNING *',
    [productId, vendorId]
  );
  return rows[0];
}

export async function getOrders(vendorId, { page = 1, limit = 20, status, q } = {}) {
  const offset = (page - 1) * limit;
  const params = [vendorId];
  let where = 'o.vendor_id = $1';
  if (status) {
    params.push(status);
    where += ` AND o.status = $${params.length}`;
  }
  if (q) {
    params.push(`%${q}%`);
    where += ` AND (o.order_number ILIKE $${params.length} OR u.name ILIKE $${params.length})`;
  }
  params.push(limit, offset);

  const { rows } = await query(
    `SELECT o.*, u.name AS customer_name
     FROM orders o JOIN users u ON u.id = o.customer_id
     WHERE ${where}
     ORDER BY o.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { items: rows, meta: { page, limit } };
}

export async function getOrder(vendorId, orderId) {
  const order = await assertOrderOwnership(vendorId, orderId);
  const items = await query('SELECT * FROM order_items WHERE order_id = $1', [orderId]);
  const timeline = await query(
    'SELECT id, status, changed_by, reason, created_at FROM order_status_events WHERE order_id = $1 ORDER BY created_at',
    [orderId]
  );
  return { ...order, items: items.rows, timeline: timeline.rows };
}

export async function updateOrderStatus(vendorId, userId, orderId, status, { reason, shipmentNote } = {}) {
  const order = await assertOrderOwnership(vendorId, orderId);
  assertValidOrderTransition(order.status, status);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (status === 'cancelled') {
      const items = await client.query('SELECT product_id, quantity FROM order_items WHERE order_id = $1', [orderId]);
      for (const item of items.rows) {
        await client.query(
          'UPDATE products SET stock = stock + $1, reserved_stock = GREATEST(reserved_stock - $1, 0), updated_at = now() WHERE id = $2',
          [item.quantity, item.product_id]
        );
      }
    }
    const { rows } = await client.query(
      `UPDATE orders SET status = $1, shipment_note = COALESCE($2, shipment_note), updated_at = now()
       WHERE id = $3 RETURNING *`,
      [status, shipmentNote, orderId]
    );
    await client.query(
      'INSERT INTO order_status_events (order_id, status, changed_by, reason) VALUES ($1, $2, $3, $4)',
      [orderId, status, userId, reason || `Status updated to ${status}`]
    );
    await publishOrderStatusEvent(rows[0], { client });
    await client.query('COMMIT');
    return { ...rows[0], customer_name: order.customer_name };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function getInventory(vendorId, { page = 1, limit = 50, lowStockOnly = false } = {}) {
  const offset = (page - 1) * limit;
  const params = [vendorId];
  let where = 'vendor_id = $1 AND deleted_at IS NULL';
  if (lowStockOnly) where += ' AND stock <= low_stock_threshold';
  params.push(limit, offset);

  const { rows } = await query(
    `SELECT id, name, sku, stock, reserved_stock,
            GREATEST(stock - reserved_stock, 0) AS available_stock,
            low_stock_threshold, is_active
     FROM products WHERE ${where}
     ORDER BY stock ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { items: rows, meta: { page, limit } };
}

export async function updateInventory(vendorId, userId, updates) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const results = [];
    for (const item of updates) {
      const locked = await client.query(
        'SELECT * FROM products WHERE id = $1 AND vendor_id = $2 FOR UPDATE',
        [item.productId, vendorId]
      );
      const product = locked.rows[0];
      if (!product) throw new HttpError(404, 'Product not found');
      const newStock = item.stock;
      if (newStock < 0) throw new HttpError(422, `${product.name}: stock cannot be negative`);
      if (newStock < product.reserved_stock) {
        throw new HttpError(422, `${product.name}: stock cannot be below reserved quantity (${product.reserved_stock})`);
      }
      const { rows } = await client.query(
        'UPDATE products SET stock = $1, low_stock_threshold = COALESCE($2, low_stock_threshold), updated_at = now() WHERE id = $3 RETURNING *',
        [newStock, item.lowStockThreshold, item.productId]
      );
      await recordInventoryChange(client, {
        productId: item.productId,
        vendorId,
        changeType: 'bulk_update',
        before: product.stock,
        change: newStock - product.stock,
        after: newStock,
        reason: item.reason || 'Bulk inventory update',
        userId
      });
      results.push(rows[0]);
      if (newStock <= rows[0].low_stock_threshold) {
        await publishVendorLowStockEvent(vendorId, rows[0]);
      }
    }
    await client.query('COMMIT');
    return results;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function getInventoryHistory(vendorId, productId, { limit = 50 } = {}) {
  await assertProductOwnership(vendorId, productId);
  const { rows } = await query(
    `SELECT * FROM inventory_history WHERE product_id = $1 AND vendor_id = $2
     ORDER BY created_at DESC LIMIT $3`,
    [productId, vendorId, limit]
  );
  return rows;
}

export async function getDeliveryZones(vendorId) {
  const { rows } = await query(
    'SELECT * FROM delivery_zones WHERE vendor_id = $1 ORDER BY city, name',
    [vendorId]
  );
  return rows;
}

export async function updateDeliveryZones(vendorId, zones) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const results = [];
    for (const zone of zones) {
      if (zone.id) {
        const { rows } = await client.query(
          `UPDATE delivery_zones SET
             name = COALESCE($3, name), city = COALESCE($4, city), sub_city = COALESCE($5, sub_city),
             kebele = COALESCE($6, kebele), fee_etb = COALESCE($7, fee_etb),
             min_order_etb = COALESCE($8, min_order_etb), estimated_minutes = COALESCE($9, estimated_minutes),
             is_active = COALESCE($10, is_active), updated_at = now()
           WHERE id = $1 AND vendor_id = $2 RETURNING *`,
          [zone.id, vendorId, zone.name, zone.city, zone.subCity, zone.kebele, zone.feeEtb, zone.minOrderEtb, zone.estimatedMinutes, zone.isActive]
        );
        if (!rows[0]) throw new HttpError(404, 'Delivery zone not found');
        results.push(rows[0]);
      } else {
        const dup = await client.query(
          'SELECT id FROM delivery_zones WHERE vendor_id = $1 AND lower(name) = lower($2)',
          [vendorId, zone.name]
        );
        if (dup.rows[0]) throw new HttpError(409, `Delivery zone "${zone.name}" already exists`);
        const { rows } = await client.query(
          `INSERT INTO delivery_zones (vendor_id, name, city, sub_city, kebele, fee_etb, min_order_etb, estimated_minutes, is_active)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
          [vendorId, zone.name, zone.city || 'Mekelle', zone.subCity, zone.kebele, zone.feeEtb ?? 0, zone.minOrderEtb ?? 0, zone.estimatedMinutes ?? 60, zone.isActive ?? true]
        );
        results.push(rows[0]);
      }
    }
    await client.query('COMMIT');
    return results;
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') throw new HttpError(409, 'Duplicate delivery zone');
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteDeliveryZone(vendorId, zoneId) {
  const { rows } = await query(
    'DELETE FROM delivery_zones WHERE id = $1 AND vendor_id = $2 RETURNING id',
    [zoneId, vendorId]
  );
  if (!rows[0]) throw new HttpError(404, 'Delivery zone not found');
}

export async function getCoupons(vendorId) {
  const { rows } = await query(
    'SELECT * FROM vendor_coupons WHERE vendor_id = $1 ORDER BY created_at DESC',
    [vendorId]
  );
  return rows;
}

export async function createCoupon(vendorId, payload) {
  const { rows } = await query(
    `INSERT INTO vendor_coupons (
       vendor_id, code, discount_type, discount_value, min_purchase_etb, max_discount_etb,
       usage_limit, per_customer_limit, expires_at, is_active
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [
      vendorId,
      payload.code.toUpperCase(),
      payload.discountType,
      payload.discountValue,
      payload.minPurchaseEtb ?? 0,
      payload.maxDiscountEtb || null,
      payload.usageLimit || null,
      payload.perCustomerLimit ?? 1,
      payload.expiresAt || null,
      payload.isActive ?? true
    ]
  );
  return rows[0];
}

export async function updateCoupon(vendorId, couponId, payload) {
  const { rows } = await query(
    `UPDATE vendor_coupons SET
       discount_type = COALESCE($3, discount_type),
       discount_value = COALESCE($4, discount_value),
       min_purchase_etb = COALESCE($5, min_purchase_etb),
       max_discount_etb = COALESCE($6, max_discount_etb),
       usage_limit = COALESCE($7, usage_limit),
       per_customer_limit = COALESCE($8, per_customer_limit),
       expires_at = COALESCE($9, expires_at),
       is_active = COALESCE($10, is_active),
       updated_at = now()
     WHERE id = $1 AND vendor_id = $2 RETURNING *`,
    [couponId, vendorId, payload.discountType, payload.discountValue, payload.minPurchaseEtb, payload.maxDiscountEtb, payload.usageLimit, payload.perCustomerLimit, payload.expiresAt, payload.isActive]
  );
  if (!rows[0]) throw new HttpError(404, 'Coupon not found');
  return rows[0];
}

export async function deleteCoupon(vendorId, couponId) {
  const { rows } = await query(
    'DELETE FROM vendor_coupons WHERE id = $1 AND vendor_id = $2 RETURNING id',
    [couponId, vendorId]
  );
  if (!rows[0]) throw new HttpError(404, 'Coupon not found');
}

export async function validateCoupon(vendorId, code, { customerId, orderTotalEtb } = {}) {
  const { rows } = await query(
    'SELECT * FROM vendor_coupons WHERE vendor_id = $1 AND upper(code) = upper($2)',
    [vendorId, code]
  );
  const coupon = rows[0];
  if (!coupon) throw new HttpError(404, 'Coupon not found');
  if (!coupon.is_active) throw new HttpError(422, 'Coupon is not active');
  if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
    throw new HttpError(422, 'Coupon has expired');
  }
  if (orderTotalEtb !== undefined && Number(orderTotalEtb) < Number(coupon.min_purchase_etb)) {
    throw new HttpError(422, `Minimum purchase of ${coupon.min_purchase_etb} ETB required`);
  }
  if (coupon.usage_limit !== null) {
    const usage = await query('SELECT count(*)::int AS count FROM coupon_usages WHERE coupon_id = $1', [coupon.id]);
    if (usage.rows[0].count >= coupon.usage_limit) {
      throw new HttpError(422, 'Coupon usage limit reached');
    }
  }
  if (customerId && coupon.per_customer_limit !== null) {
    const customerUsage = await query(
      'SELECT count(*)::int AS count FROM coupon_usages WHERE coupon_id = $1 AND customer_id = $2',
      [coupon.id, customerId]
    );
    if (customerUsage.rows[0].count >= coupon.per_customer_limit) {
      throw new HttpError(422, 'Per-customer coupon limit reached');
    }
  }

  let discountEtb = 0;
  if (orderTotalEtb !== undefined) {
    if (coupon.discount_type === 'percentage') {
      discountEtb = (Number(orderTotalEtb) * Number(coupon.discount_value)) / 100;
      if (coupon.max_discount_etb !== null) {
        discountEtb = Math.min(discountEtb, Number(coupon.max_discount_etb));
      }
    } else {
      discountEtb = Number(coupon.discount_value);
    }
    discountEtb = Math.min(discountEtb, Number(orderTotalEtb));
  }

  return { coupon, discountEtb, valid: true };
}

export async function recordCouponUsage(couponId, customerId, orderId) {
  await query(
    'INSERT INTO coupon_usages (coupon_id, customer_id, order_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
    [couponId, customerId, orderId]
  );
}

export async function getReviews(vendorId, { page = 1, limit = 20, rating, sort = 'newest' } = {}) {
  const offset = (page - 1) * limit;
  const params = [vendorId];
  let where = 'p.vendor_id = $1';
  if (rating) {
    params.push(rating);
    where += ` AND r.rating = $${params.length}`;
  }
  const orderBy = sort === 'oldest' ? 'r.created_at ASC' : sort === 'rating' ? 'r.rating DESC' : 'r.created_at DESC';
  params.push(limit, offset);

  const { rows } = await query(
    `SELECT r.*, p.name AS product_name, u.name AS author_name
     FROM reviews r
     JOIN products p ON p.id = r.product_id
     JOIN users u ON u.id = r.user_id
     WHERE ${where}
     ORDER BY ${orderBy}
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  const breakdown = await query(
    `SELECT r.rating, count(*)::int AS count
     FROM reviews r JOIN products p ON p.id = r.product_id
     WHERE p.vendor_id = $1 GROUP BY r.rating ORDER BY r.rating DESC`,
    [vendorId]
  );
  const avg = await query(
    `SELECT coalesce(round(avg(r.rating)::numeric, 1), 0) AS average
     FROM reviews r JOIN products p ON p.id = r.product_id WHERE p.vendor_id = $1`,
    [vendorId]
  );

  return { items: rows, meta: { page, limit }, averageRating: Number(avg.rows[0].average), breakdown: breakdown.rows };
}

export async function replyReview(vendorId, reviewId, reply) {
  const check = await query(
    `SELECT r.id FROM reviews r JOIN products p ON p.id = r.product_id
     WHERE r.id = $1 AND p.vendor_id = $2`,
    [reviewId, vendorId]
  );
  if (!check.rows[0]) throw new HttpError(404, 'Review not found');
  const { rows } = await query(
    'UPDATE reviews SET vendor_reply = $1, vendor_reply_at = now() WHERE id = $2 RETURNING *',
    [reply, reviewId]
  );
  const review = await query(
    `SELECT r.user_id AS customer_id, p.name AS product_name
     FROM reviews r JOIN products p ON p.id = r.product_id WHERE r.id = $1`,
    [reviewId]
  );
  if (review.rows[0]) {
    await publishDomainEvent(DomainEvents.REVIEW_REPLIED, {
      reviewId,
      customerId: review.rows[0].customer_id,
      replyPreview: reply.slice(0, 120),
      productName: review.rows[0].product_name
    }, { idempotencyKey: `review.replied:${reviewId}` });
  }
  return rows[0];
}

export async function reportReview(vendorId, reviewId) {
  const check = await query(
    `SELECT r.id FROM reviews r JOIN products p ON p.id = r.product_id
     WHERE r.id = $1 AND p.vendor_id = $2`,
    [reviewId, vendorId]
  );
  if (!check.rows[0]) throw new HttpError(404, 'Review not found');
  await query('UPDATE reviews SET is_reported = true WHERE id = $1', [reviewId]);
}

export async function getAnalytics(vendorId, { period = 'month', from, to } = {}) {
  const periodMap = {
    today: "created_at >= date_trunc('day', now())",
    week: "created_at >= date_trunc('week', now())",
    month: "created_at >= date_trunc('month', now())",
    quarter: "created_at >= date_trunc('quarter', now())",
    year: "created_at >= date_trunc('year', now())"
  };
  let dateFilter = periodMap[period] || periodMap.month;
  const params = [vendorId];
  if (from && to) {
    params.push(from, to);
    dateFilter = `created_at >= $${params.length - 1}::date AND created_at < ($${params.length}::date + interval '1 day')`;
  }

  const [summary, topProducts, categories, trends, customers] = await Promise.all([
    query(
      `SELECT
         count(*)::int AS total_orders,
         count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_orders,
         coalesce(sum(total_etb) FILTER (WHERE status != 'cancelled'), 0) AS revenue,
         coalesce(avg(total_etb) FILTER (WHERE status != 'cancelled'), 0) AS avg_order_value
       FROM orders WHERE vendor_id = $1 AND ${dateFilter}`,
      params
    ),
    query(
      `SELECT oi.name_snapshot AS name, sum(oi.quantity)::int AS units, sum(oi.unit_price_etb * oi.quantity) AS revenue
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE o.vendor_id = $1 AND o.status != 'cancelled' AND ${dateFilter.replace(/created_at/g, 'o.created_at')}
       GROUP BY oi.name_snapshot ORDER BY revenue DESC LIMIT 10`,
      params
    ),
    query(
      `SELECT c.name AS category, sum(oi.unit_price_etb * oi.quantity) AS revenue, count(DISTINCT o.id)::int AS orders
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN products p ON p.id = oi.product_id
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE o.vendor_id = $1 AND o.status != 'cancelled' AND ${dateFilter.replace(/created_at/g, 'o.created_at')}
       GROUP BY c.name ORDER BY revenue DESC`,
      params
    ),
    query(
      `SELECT date_trunc('day', created_at)::date AS day, count(*)::int AS orders,
              coalesce(sum(total_etb) FILTER (WHERE status != 'cancelled'), 0) AS revenue
       FROM orders WHERE vendor_id = $1 AND ${dateFilter}
       GROUP BY day ORDER BY day`,
      params
    ),
    query(
      `SELECT count(DISTINCT customer_id)::int AS unique_customers
       FROM orders WHERE vendor_id = $1 AND ${dateFilter}`,
      params
    )
  ]);

  const s = summary.rows[0];
  const totalOrders = s.total_orders || 0;
  const cancelled = s.cancelled_orders || 0;

  return {
    period,
    revenue: Number(s.revenue),
    orders: totalOrders,
    avgOrderValue: Number(s.avg_order_value),
    cancellationRate: totalOrders ? Math.round((cancelled / totalOrders) * 100) : 0,
    conversionRate: 0,
    refundReadiness: true,
    uniqueCustomers: customers.rows[0].unique_customers,
    topProducts: topProducts.rows.map((r) => ({ ...r, revenue: Number(r.revenue) })),
    categoryPerformance: categories.rows.map((r) => ({ ...r, revenue: Number(r.revenue) })),
    salesTrends: trends.rows.map((r) => ({ ...r, revenue: Number(r.revenue) }))
  };
}

export async function getCustomers(vendorId) {
  const { rows } = await query(
    `SELECT o.customer_id, u.name AS customer_name,
            count(*)::int AS order_count,
            max(o.created_at) AS last_order_at,
            coalesce(sum(o.total_etb) FILTER (WHERE o.status != 'cancelled'), 0) AS total_spent,
            vcn.note AS vendor_note
     FROM orders o
     JOIN users u ON u.id = o.customer_id
     LEFT JOIN vendor_customer_notes vcn ON vcn.vendor_id = o.vendor_id AND vcn.customer_id = o.customer_id
     WHERE o.vendor_id = $1
     GROUP BY o.customer_id, u.name, vcn.note
     ORDER BY last_order_at DESC`,
    [vendorId]
  );
  return rows.map((r) => ({
    customerId: r.customer_id,
    customerName: r.customer_name,
    orderCount: r.order_count,
    lastOrderAt: r.last_order_at,
    totalSpent: Number(r.total_spent),
    vendorNote: r.vendor_note
  }));
}

export async function upsertCustomerNote(vendorId, customerId, note) {
  const { rows } = await query(
    `INSERT INTO vendor_customer_notes (vendor_id, customer_id, note)
     VALUES ($1, $2, $3)
     ON CONFLICT (vendor_id, customer_id) DO UPDATE SET note = EXCLUDED.note, updated_at = now()
     RETURNING *`,
    [vendorId, customerId, note]
  );
  return rows[0];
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

export async function getCategories() {
  const { rows } = await query('SELECT * FROM categories ORDER BY name');
  return rows;
}
