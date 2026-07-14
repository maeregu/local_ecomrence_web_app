import { publishDomainEvent, DomainEvents } from '../eventBus.js';
import { query } from '../../db/index.js';

const STATUS_EVENT_MAP = {
  confirmed: DomainEvents.ORDER_CONFIRMED,
  packed: DomainEvents.ORDER_PACKED,
  shipped: DomainEvents.ORDER_SHIPPED,
  delivered: DomainEvents.ORDER_DELIVERED,
  cancelled: DomainEvents.ORDER_CANCELLED
};

export async function publishOrderStatusEvent(order, { client } = {}) {
  const eventType = STATUS_EVENT_MAP[order.status];
  if (!eventType) return null;
  return publishDomainEvent(eventType, {
    orderId: order.id,
    orderNumber: order.order_number,
    customerId: order.customer_id,
    vendorId: order.vendor_id,
    status: order.status
  }, {
    idempotencyKey: `${eventType}:${order.id}`,
    client
  });
}

export async function publishOrderCreatedEvents({ parentOrder, vendorOrders, customerId, grandTotalEtb }, { client } = {}) {
  await publishDomainEvent(DomainEvents.ORDER_CREATED, {
    parentOrderId: parentOrder.id,
    orderNumber: parentOrder.order_number,
    customerId,
    vendorCount: vendorOrders.length,
    grandTotalEtb
  }, {
    idempotencyKey: `order.created:${parentOrder.id}`,
    client
  });

  for (const order of vendorOrders) {
    const vendor = await (client || { query }).query(
      'SELECT user_id FROM vendors WHERE id = $1',
      [order.vendor_id]
    );
    if (!vendor.rows[0]) continue;
    await publishDomainEvent(DomainEvents.VENDOR_NEW_ORDER, {
      orderId: order.id,
      orderNumber: order.order_number,
      vendorUserId: vendor.rows[0].user_id,
      vendorId: order.vendor_id
    }, {
      idempotencyKey: `vendor.new_order:${order.id}`,
      client
    });
  }
}

export async function publishVendorLowStockEvent(vendorId, product) {
  const vendor = await query('SELECT user_id FROM vendors WHERE id = $1', [vendorId]);
  if (!vendor.rows[0]) return null;
  return publishDomainEvent(DomainEvents.VENDOR_LOW_STOCK, {
    vendorUserId: vendor.rows[0].user_id,
    vendorId,
    productId: product.id,
    productName: product.name,
    stock: product.stock
  }, {
    idempotencyKey: `vendor.low_stock:${product.id}:${product.stock}`
  });
}
