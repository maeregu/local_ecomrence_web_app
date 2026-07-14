import { del, get, patch, post } from '../lib/apiClient.js';

export async function previewCheckout(deliveryZone, promotionCodes = []) {
  const query = { deliveryZone };
  if (promotionCodes.length) query.promotionCodes = promotionCodes.join(',');
  const { data } = await get('/api/orders/checkout/preview', { query });
  return data;
}

export async function createOrder(payload, idempotencyKey) {
  const { data } = await post('/api/orders/checkout', payload, {
    headers: { 'Idempotency-Key': idempotencyKey }
  });
  return data;
}

export async function getOrders({ page = 1, limit = 10, status } = {}) {
  const result = await get('/api/orders', { query: { page, limit, status } });
  return { orders: result.data, meta: result.meta };
}

export async function getParentOrders({ page = 1, limit = 10, status, q, sort } = {}) {
  const result = await get('/api/orders/parent', { query: { page, limit, status, q, sort } });
  return { orders: result.data, meta: result.meta };
}

export async function getOrder(id) {
  const { data } = await get(`/api/orders/${id}`);
  return data;
}

export async function getParentOrder(id) {
  const { data } = await get(`/api/orders/parent/${id}`);
  return data;
}

export async function cancelOrder(id, reason) {
  const { data } = await post(`/api/orders/${id}/cancel`, { reason });
  return data;
}

export async function confirmOrder(id, reason) {
  const { data } = await patch(`/api/orders/${id}/status`, { status: 'confirmed', reason });
  return data;
}

export async function updateOrderStatus(id, status, reason) {
  const { data } = await patch(`/api/orders/${id}/status`, { status, reason });
  return data;
}

export async function trackOrder(id) {
  return getOrder(id);
}
