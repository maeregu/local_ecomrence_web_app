import { pool } from '../db/index.js';
import { HttpError } from '../utils/http.js';
import { resolveCheckoutPromotions, recordPromotionUsages } from './promotionEngine.js';
import { publishOrderCreatedEvents, publishOrderStatusEvent } from './notifications/orderEvents.js';
import { createPayment } from './paymentService.js';

function makeOrderNumber(prefix) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

async function recordStatusEvent(client, orderId, status, userId, reason = null) {
  await client.query(
    `INSERT INTO order_status_events (order_id, status, changed_by, reason) VALUES ($1, $2, $3, $4)`,
    [orderId, status, userId, reason]
  );
}

export async function previewCheckout(userId, deliveryZone, { promotionCodes = [] } = {}) {
  const { rows: items } = await pool.query(
    `SELECT ci.quantity, p.id AS product_id, p.name, p.price_etb, p.stock, p.is_active,
            p.vendor_id, p.category_id, v.status AS vendor_status, v.business_name
     FROM carts c
     JOIN cart_items ci ON ci.cart_id = c.id
     JOIN products p ON p.id = ci.product_id
     JOIN vendors v ON v.id = p.vendor_id
     WHERE c.user_id = $1
     ORDER BY p.vendor_id`,
    [userId]
  );

  if (!items.length) throw new HttpError(422, 'Your cart is empty');

  validateCartItems(items);

  const vendorGroups = groupByVendor(items);
  const vendors = [];
  let subtotalEtb = 0;
  let deliveryFeeEtb = 0;
  let maxMinutes = 0;

  for (const [vendorId, vendorItems] of vendorGroups.entries()) {
    const zone = await pool.query(
      `SELECT fee_etb, estimated_minutes FROM delivery_zones
       WHERE vendor_id = $1 AND lower(name) = lower($2) LIMIT 1`,
      [vendorId, deliveryZone]
    );
    if (!zone.rows[0]) {
      throw new HttpError(422, `Delivery zone "${deliveryZone}" is not available for ${vendorItems[0].business_name}`);
    }
    const vendorSubtotal = vendorItems.reduce((sum, item) => sum + Number(item.price_etb) * item.quantity, 0);
    const fee = Number(zone.rows[0].fee_etb);
    subtotalEtb += vendorSubtotal;
    deliveryFeeEtb += fee;
    maxMinutes = Math.max(maxMinutes, zone.rows[0].estimated_minutes);
    vendors.push({
      vendorId,
      businessName: vendorItems[0].business_name,
      itemCount: vendorItems.length,
      subtotalEtb: vendorSubtotal,
      deliveryFeeEtb: fee
    });
  }

  const categoryIds = [...new Set(items.map((i) => i.category_id).filter(Boolean))];
  const vendorSubtotals = vendors.map((v) => ({ vendorId: v.vendorId, subtotalEtb: v.subtotalEtb }));

  let promotionResult = { applied: [], totalDiscountEtb: 0, grandTotalEtb: subtotalEtb + deliveryFeeEtb, promotionError: null };
  if (promotionCodes.length) {
    try {
      promotionResult = await resolveCheckoutPromotions({
        codes: promotionCodes,
        customerId: userId,
        subtotalEtb,
        deliveryFeeEtb,
        categoryIds,
        vendorSubtotals
      });
    } catch (err) {
      if (err instanceof HttpError && [404, 422].includes(err.status)) {
        promotionResult.promotionError = err.message;
      } else {
        throw err;
      }
    }
  }

  return {
    subtotalEtb,
    deliveryFeeEtb,
    discountEtb: promotionResult.totalDiscountEtb,
    appliedPromotions: promotionResult.applied,
    promotionError: promotionResult.promotionError,
    grandTotalEtb: promotionResult.grandTotalEtb,
    estimatedDeliveryMinutes: maxMinutes,
    vendorCount: vendors.length,
    vendors
  };
}

export async function createCheckout({
  userId,
  deliveryZone,
  deliveryAddress,
  paymentMethod,
  customerNote,
  idempotencyKey,
  promotionCodes = []
}) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    if (idempotencyKey) {
      const existing = await client.query(
        `SELECT parent_order_id FROM checkout_idempotency
         WHERE customer_id = $1 AND idempotency_key = $2`,
        [userId, idempotencyKey]
      );
      if (existing.rows[0]) {
        await client.query('COMMIT');
        return getParentOrderDetail(null, existing.rows[0].parent_order_id, userId, 'customer');
      }
    }

    const cart = await client.query('SELECT id FROM carts WHERE user_id = $1 FOR UPDATE', [userId]);
    if (!cart.rows[0]) throw new HttpError(422, 'Your cart is empty');

    const { rows: items } = await client.query(
      `SELECT ci.id AS cart_item_id, ci.quantity, p.id AS product_id, p.name, p.price_etb, p.stock,
              p.is_active, p.vendor_id, p.category_id, v.status AS vendor_status, v.business_name
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
       JOIN vendors v ON v.id = p.vendor_id
       WHERE ci.cart_id = $1
       ORDER BY p.id
       FOR UPDATE OF p`,
      [cart.rows[0].id]
    );

    if (!items.length) throw new HttpError(422, 'Your cart is empty');
    validateCartItems(items);

    const vendorGroups = groupByVendor(items);
    const parentNumber = makeOrderNumber('MKP');
    let grandSubtotal = 0;
    let grandDelivery = 0;
    let maxMinutes = 0;
    const vendorSubtotals = [];

    const parentInsert = await client.query(
      `INSERT INTO parent_orders (
         customer_id, order_number, payment_method, payment_status,
         delivery_zone, delivery_address, customer_note,
         subtotal_etb, delivery_fee_etb, discount_etb, grand_total_etb, estimated_delivery_minutes
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, 0, 0, 0, 0, 0)
       RETURNING *`,
      [
        userId,
        parentNumber,
        paymentMethod,
        paymentMethod === 'cash_on_delivery' ? 'collect_on_delivery' : 'provider_pending',
        deliveryZone,
        deliveryAddress,
        customerNote || null
      ]
    );
    const parentOrder = parentInsert.rows[0];
    const vendorOrders = [];

    for (const [vendorId, vendorItems] of vendorGroups.entries()) {
      const zone = await client.query(
        `SELECT fee_etb, estimated_minutes FROM delivery_zones
         WHERE vendor_id = $1 AND lower(name) = lower($2) LIMIT 1`,
        [vendorId, deliveryZone]
      );
      if (!zone.rows[0]) {
        throw new HttpError(422, `Delivery zone "${deliveryZone}" is not available for ${vendorItems[0].business_name}`);
      }

      const deliveryFee = Number(zone.rows[0].fee_etb);
      const estimatedMinutes = zone.rows[0].estimated_minutes;
      maxMinutes = Math.max(maxMinutes, estimatedMinutes);

      for (const item of vendorItems) {
        const locked = await client.query(
          `SELECT stock, price_etb, is_active, name FROM products WHERE id = $1 FOR UPDATE`,
          [item.product_id]
        );
        const product = locked.rows[0];
        if (!product?.is_active) throw new HttpError(422, `${item.name} is no longer available`);
        if (product.stock < item.quantity) {
          throw new HttpError(422, `${product.name} has only ${product.stock} left`);
        }
        item.price_etb = product.price_etb;
        item.name = product.name;
      }

      const subtotal = vendorItems.reduce((sum, item) => sum + Number(item.price_etb) * item.quantity, 0);
      grandSubtotal += subtotal;
      grandDelivery += deliveryFee;
      vendorSubtotals.push({ vendorId, subtotalEtb: subtotal });

      const orderNumber = makeOrderNumber('MK');
      const orderResult = await client.query(
        `INSERT INTO orders (
           customer_id, vendor_id, parent_order_id, order_number, status,
           payment_method, payment_status, delivery_zone, delivery_fee_etb,
           subtotal_etb, total_etb, customer_note, delivery_address, estimated_delivery_minutes
         ) VALUES ($1, $2, $3, $4, 'pending', $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING *`,
        [
          userId,
          vendorId,
          parentOrder.id,
          orderNumber,
          paymentMethod,
          paymentMethod === 'cash_on_delivery' ? 'collect_on_delivery' : 'provider_pending',
          deliveryZone,
          deliveryFee,
          subtotal,
          subtotal + deliveryFee,
          customerNote || null,
          deliveryAddress,
          estimatedMinutes
        ]
      );
      const order = orderResult.rows[0];

      await recordStatusEvent(client, order.id, 'pending', userId, 'Order placed');

      for (const item of vendorItems) {
        const stockUpdate = await client.query(
          `UPDATE products SET stock = stock - $1, updated_at = now()
           WHERE id = $2 AND stock >= $1 AND is_active = true
           RETURNING id`,
          [item.quantity, item.product_id]
        );
        if (!stockUpdate.rows[0]) {
          throw new HttpError(422, `${item.name} is out of stock. Please refresh your cart.`);
        }
        await client.query(
          `INSERT INTO order_items (order_id, product_id, name_snapshot, unit_price_etb, quantity)
           VALUES ($1, $2, $3, $4, $5)`,
          [order.id, item.product_id, item.name, item.price_etb, item.quantity]
        );
      }

      vendorOrders.push(order);
    }

    const categoryIds = [...new Set(items.map((i) => i.category_id).filter(Boolean))];
    const promotionResult = promotionCodes.length
      ? await resolveCheckoutPromotions({
        codes: promotionCodes,
        customerId: userId,
        subtotalEtb: grandSubtotal,
        deliveryFeeEtb: grandDelivery,
        categoryIds,
        vendorSubtotals
      })
      : { applied: [], totalDiscountEtb: 0, grandTotalEtb: grandSubtotal + grandDelivery };

    const grandTotal = promotionResult.grandTotalEtb;

    await client.query(
      `UPDATE parent_orders
       SET subtotal_etb = $1, delivery_fee_etb = $2, discount_etb = $3, grand_total_etb = $4,
           applied_promotions = $5::jsonb, estimated_delivery_minutes = $6, updated_at = now()
       WHERE id = $7`,
      [
        grandSubtotal,
        grandDelivery,
        promotionResult.totalDiscountEtb,
        grandTotal,
        JSON.stringify(promotionResult.applied),
        maxMinutes,
        parentOrder.id
      ]
    );

    if (promotionResult.applied.length) {
      const vendorOrderMap = new Map(vendorOrders.map((o) => [o.vendor_id, o.id]));
      await recordPromotionUsages(client, {
        applied: promotionResult.applied,
        customerId: userId,
        vendorOrderMap
      });
    }

    await client.query('DELETE FROM cart_items WHERE cart_id = $1', [cart.rows[0].id]);

    if (idempotencyKey) {
    await client.query(
      `INSERT INTO checkout_idempotency (idempotency_key, customer_id, parent_order_id)
       VALUES ($1, $2, $3)`,
      [idempotencyKey, userId, parentOrder.id]
    );
    }

    await publishOrderCreatedEvents({
      parentOrder,
      vendorOrders,
      customerId: userId,
      grandTotalEtb: grandTotal
    }, { client });

    const paymentResult = await createPayment({
      parentOrderId: parentOrder.id,
      customerId: userId,
      paymentMethod,
      amountEtb: grandTotal,
      idempotencyKey: idempotencyKey ? `payment:${idempotencyKey}` : undefined,
      metadata: { orderNumber: parentNumber }
    }, { client });

    await client.query('COMMIT');
    const orderDetail = await getParentOrderDetail(pool, parentOrder.id, userId, 'customer');
    return { ...orderDetail, payment: paymentResult.payment, checkoutUrl: paymentResult.checkoutUrl };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function validateCartItems(items) {
  for (const item of items) {
    if (!item.is_active) throw new HttpError(422, `${item.name} is no longer available`);
    if (item.vendor_status !== 'approved') {
      throw new HttpError(422, `${item.business_name} is not accepting orders right now`);
    }
    if (item.stock < item.quantity) {
      throw new HttpError(422, `${item.name} has only ${item.stock} left`);
    }
  }
}

function groupByVendor(items) {
  return items.reduce((map, item) => {
    const list = map.get(item.vendor_id) || [];
    list.push(item);
    map.set(item.vendor_id, list);
    return map;
  }, new Map());
}

export async function getParentOrderDetail(_db, parentOrderId, userId, role) {
  const parentResult = await pool.query(
    `SELECT po.*, u.name AS customer_name
     FROM parent_orders po
     JOIN users u ON u.id = po.customer_id
     WHERE po.id = $1 AND ($2 = 'admin' OR po.customer_id = $3)`,
    [parentOrderId, role, userId]
  );
  const parent = parentResult.rows[0];
  if (!parent) throw new HttpError(404, 'Order not found');

  const ordersResult = await pool.query(
    `SELECT o.*, v.business_name,
       COALESCE(json_agg(oi.*) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
     FROM orders o
     JOIN vendors v ON v.id = o.vendor_id
     LEFT JOIN order_items oi ON oi.order_id = o.id
     WHERE o.parent_order_id = $1
     GROUP BY o.id, v.business_name
     ORDER BY o.created_at`,
    [parentOrderId]
  );

  return { ...parent, vendorOrders: ordersResult.rows };
}

export async function cancelOrder(orderId, userId, role, reason = 'Cancelled by customer') {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const order = await client.query(
      `SELECT o.*, v.user_id AS vendor_user_id
       FROM orders o JOIN vendors v ON v.id = o.vendor_id
       WHERE o.id = $1`,
      [orderId]
    );
    if (!order.rows[0]) throw new HttpError(404, 'Order not found');
    const row = order.rows[0];

    if (role === 'customer' && row.customer_id !== userId) throw new HttpError(403, 'Not your order');
    if (role === 'vendor' && row.vendor_user_id !== userId) throw new HttpError(403, 'Not your order');
    if (!['pending', 'confirmed'].includes(row.status)) {
      throw new HttpError(422, 'This order can no longer be cancelled');
    }

    const items = await client.query('SELECT product_id, quantity FROM order_items WHERE order_id = $1', [orderId]);
    for (const item of items.rows) {
      await client.query(
        'UPDATE products SET stock = stock + $1, updated_at = now() WHERE id = $2',
        [item.quantity, item.product_id]
      );
    }

    const updated = await client.query(
      `UPDATE orders SET status = 'cancelled', updated_at = now() WHERE id = $1 RETURNING *`,
      [orderId]
    );
    await recordStatusEvent(client, orderId, 'cancelled', userId, reason);
    await publishOrderStatusEvent(updated.rows[0], { client });
    await client.query('COMMIT');
    return updated.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function updateOrderStatus(orderId, status, userId, role, reason = null) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const scope = await client.query(
      `SELECT o.id FROM orders o
       JOIN vendors v ON v.id = o.vendor_id
       WHERE o.id = $1 AND ($2 = 'admin' OR v.user_id = $3)`,
      [orderId, role, userId]
    );
    if (!scope.rows[0]) throw new HttpError(404, 'Order not found');

    const { rows } = await client.query(
      `UPDATE orders SET status = $1, updated_at = now() WHERE id = $2 RETURNING *`,
      [status, orderId]
    );
    await recordStatusEvent(client, orderId, status, userId, reason);
    await publishOrderStatusEvent(rows[0], { client });
    await client.query('COMMIT');
    return rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
