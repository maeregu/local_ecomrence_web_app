import { del, get, patch, post, put, request } from '../lib/apiClient.js';

export async function getDashboard() {
  const { data } = await get('/api/vendor/dashboard');
  return data;
}

export async function getStore() {
  const { data } = await get('/api/vendor/store');
  return data;
}

export async function updateStore(payload) {
  const { data } = await patch('/api/vendor/store', payload);
  return data;
}

export async function uploadStoreLogo(file) {
  const formData = new FormData();
  formData.append('logo', file);
  const { data } = await request('/api/vendor/store/logo', { method: 'POST', body: formData });
  return data;
}

export async function getProducts({ page = 1, limit = 20, q, includeInactive } = {}) {
  const result = await get('/api/vendor/products', { query: { page, limit, q, includeInactive } });
  return { items: result.data, meta: result.meta };
}

export async function getProduct(id) {
  const { data } = await get(`/api/vendor/products/${id}`);
  return data;
}

export async function createProduct(payload, files = []) {
  const formData = new FormData();
  Object.entries(payload).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) formData.append(key, JSON.stringify(value));
    else formData.append(key, String(value));
  });
  files.forEach((file) => formData.append('images', file));
  const { data } = await request('/api/vendor/products', { method: 'POST', body: formData });
  return data;
}

export async function updateProduct(id, payload) {
  const { data } = await patch(`/api/vendor/products/${id}`, payload);
  return data;
}

export async function deleteProduct(id) {
  await del(`/api/vendor/products/${id}`);
}

export async function restoreProduct(id) {
  const { data } = await post(`/api/vendor/products/${id}/restore`);
  return data;
}

export async function getOrders({ page = 1, limit = 20, status, q } = {}) {
  const result = await get('/api/vendor/orders', { query: { page, limit, status, q } });
  return { items: result.data, meta: result.meta };
}

export async function getOrder(id) {
  const { data } = await get(`/api/vendor/orders/${id}`);
  return data;
}

export async function updateOrderStatus(id, status, { reason, shipmentNote } = {}) {
  const { data } = await patch(`/api/vendor/orders/${id}/status`, { status, reason, shipmentNote });
  return data;
}

export async function getInventory({ page = 1, limit = 50, lowStockOnly } = {}) {
  const result = await get('/api/vendor/inventory', { query: { page, limit, lowStockOnly } });
  return { items: result.data, meta: result.meta };
}

export async function updateInventory(updates) {
  const { data } = await patch('/api/vendor/inventory', { updates });
  return data;
}

export async function getInventoryHistory(productId) {
  const { data } = await get(`/api/vendor/inventory/${productId}/history`);
  return data;
}

export async function getDeliveryZones() {
  const { data } = await get('/api/vendor/delivery-zones');
  return data;
}

export async function updateDeliveryZones(zones) {
  const { data } = await put('/api/vendor/delivery-zones', { zones });
  return data;
}

export async function deleteDeliveryZone(id) {
  await del(`/api/vendor/delivery-zones/${id}`);
}

export async function getCoupons() {
  const { data } = await get('/api/vendor/coupons');
  return data;
}

export async function createCoupon(payload) {
  const { data } = await post('/api/vendor/coupons', payload);
  return data;
}

export async function updateCoupon(id, payload) {
  const { data } = await patch(`/api/vendor/coupons/${id}`, payload);
  return data;
}

export async function deleteCoupon(id) {
  await del(`/api/vendor/coupons/${id}`);
}

export async function validateCoupon(code, { customerId, orderTotalEtb } = {}) {
  const { data } = await post('/api/vendor/coupons/validate', { code, customerId, orderTotalEtb });
  return data;
}

export async function getReviews({ page = 1, limit = 20, rating, sort } = {}) {
  const result = await get('/api/vendor/reviews', { query: { page, limit, rating, sort } });
  return { items: result.data, meta: result.meta };
}

export async function replyReview(id, reply) {
  const { data } = await post(`/api/vendor/reviews/${id}/reply`, { reply });
  return data;
}

export async function reportReview(id) {
  const { data } = await post(`/api/vendor/reviews/${id}/report`);
  return data;
}

export async function getAnalytics({ period = 'month', from, to } = {}) {
  const { data } = await get('/api/vendor/analytics', { query: { period, from, to } });
  return data;
}

export async function getCustomers() {
  const { data } = await get('/api/vendor/customers');
  return data;
}

export async function getNotifications({ page = 1, limit = 20 } = {}) {
  const result = await get('/api/vendor/notifications', { query: { page, limit } });
  return { items: result.data, meta: result.meta };
}

export async function markNotificationRead(id) {
  const { data } = await patch(`/api/vendor/notifications/${id}/read`);
  return data;
}

export async function markAllNotificationsRead() {
  const { data } = await post('/api/vendor/notifications/read-all');
  return data;
}

export async function getCategories() {
  const { data } = await get('/api/vendor/categories');
  return data;
}

export async function upsertCustomerNote(customerId, note) {
  const { data } = await put(`/api/vendor/customers/${customerId}/note`, { note });
  return data;
}
