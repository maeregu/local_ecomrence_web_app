import { del, get, patch, post, put } from '../lib/apiClient.js';

// Dashboard
export async function getDashboard() {
  const { data } = await get('/api/admin/dashboard');
  return data;
}

export async function getPlatformHealth() {
  const { data } = await get('/api/admin/health');
  return data;
}

export async function getAdminProfile() {
  const { data } = await get('/api/admin/profile');
  return data;
}

// Users
export async function getUsers(params = {}) {
  const result = await get('/api/admin/users', { query: params });
  return { items: result.data, meta: result.meta };
}

export async function getUser(id) {
  const { data } = await get(`/api/admin/users/${id}`);
  return data;
}

export async function suspendUser(id, reason) {
  const { data } = await post(`/api/admin/users/${id}/suspend`, { reason });
  return data;
}

export async function restoreUser(id) {
  const { data } = await post(`/api/admin/users/${id}/restore`);
  return data;
}

// Customers
export async function getCustomers(params = {}) {
  const result = await get('/api/admin/customers', { query: params });
  return { items: result.data, meta: result.meta };
}

export async function getCustomerActivity(id) {
  const { data } = await get(`/api/admin/customers/${id}/activity`);
  return data;
}

export async function upsertCustomerNote(id, note) {
  const { data } = await put(`/api/admin/customers/${id}/note`, { note });
  return data;
}

// Vendors
export async function getVendors(params = {}) {
  const result = await get('/api/admin/vendors', { query: params });
  return { items: result.data, meta: result.meta };
}

export async function getVendor(id) {
  const { data } = await get(`/api/admin/vendors/${id}`);
  return data;
}

export async function updateVendorStatus(id, status, { reason, note } = {}) {
  const { data } = await patch(`/api/admin/vendors/${id}/status`, { status, reason, note });
  return data;
}

// Products
export async function getProducts(params = {}) {
  const result = await get('/api/admin/products', { query: params });
  return { items: result.data, meta: result.meta };
}

export async function moderateProduct(id, action, note) {
  const { data } = await post(`/api/admin/products/${id}/moderate`, { action, note });
  return data;
}

export async function bulkModerateProducts(productIds, action, note) {
  const { data } = await post('/api/admin/products/bulk-moderate', { productIds, action, note });
  return data;
}

// Orders
export async function getOrders(params = {}) {
  const result = await get('/api/admin/orders', { query: params });
  return { items: result.data, meta: result.meta };
}

export async function getOrder(id) {
  const { data } = await get(`/api/admin/orders/${id}`);
  return data;
}

// Categories
export async function getCategories() {
  const { data } = await get('/api/admin/categories');
  return data;
}

export async function createCategory(payload) {
  const { data } = await post('/api/admin/categories', payload);
  return data;
}

export async function updateCategory(id, payload) {
  const { data } = await patch(`/api/admin/categories/${id}`, payload);
  return data;
}

export async function deleteCategory(id) {
  await del(`/api/admin/categories/${id}`);
}

// Coupons
export async function getCoupons() {
  const { data } = await get('/api/admin/coupons');
  return data;
}

export async function createCoupon(payload) {
  const { data } = await post('/api/admin/coupons', payload);
  return data;
}

export async function updateCoupon(id, payload) {
  const { data } = await patch(`/api/admin/coupons/${id}`, payload);
  return data;
}

export async function getCouponUsage(id) {
  const { data } = await get(`/api/admin/coupons/${id}/usage`);
  return data;
}

// Reviews
export async function getReviews(params = {}) {
  const result = await get('/api/admin/reviews', { query: params });
  return { items: result.data, meta: result.meta };
}

export async function moderateReview(id, action) {
  const { data } = await post(`/api/admin/reviews/${id}/moderate`, { action });
  return data;
}

// Support
export async function getSupportTickets(params = {}) {
  const result = await get('/api/admin/support/tickets', { query: params });
  return { items: result.data, meta: result.meta };
}

export async function getSupportTicket(id) {
  const { data } = await get(`/api/admin/support/tickets/${id}`);
  return data;
}

export async function createSupportTicket(payload) {
  const { data } = await post('/api/admin/support/tickets', payload);
  return data;
}

export async function updateSupportTicket(id, payload) {
  const { data } = await patch(`/api/admin/support/tickets/${id}`, payload);
  return data;
}

// Disputes
export async function getDisputes(params = {}) {
  const result = await get('/api/admin/disputes', { query: params });
  return { items: result.data, meta: result.meta };
}

export async function getDispute(id) {
  const { data } = await get(`/api/admin/disputes/${id}`);
  return data;
}

export async function createDispute(payload) {
  const { data } = await post('/api/admin/disputes', payload);
  return data;
}

export async function resolveDispute(id, payload) {
  const { data } = await post(`/api/admin/disputes/${id}/resolve`, payload);
  return data;
}

// Reports
export async function getReport(type, params = {}) {
  const { data } = await get(`/api/admin/reports/${type}`, { query: params });
  return data;
}

export async function downloadReportCsv(type, params = {}) {
  const response = await get(`/api/admin/reports/${type}`, { query: { ...params, format: 'csv' }, raw: true });
  return response;
}

// Analytics
export async function getAnalytics(params = {}) {
  const { data } = await get('/api/admin/analytics', { query: params });
  return data;
}

// Payments
export async function getPayments(params = {}) {
  const result = await get('/api/admin/payments', { query: params });
  return { items: result.data, meta: result.meta };
}

// Inventory & delivery
export async function getInventory(params = {}) {
  const result = await get('/api/admin/inventory', { query: params });
  return { items: result.data, meta: result.meta };
}

export async function getDeliveryZones() {
  const { data } = await get('/api/admin/delivery-zones');
  return data;
}

// Settings
export async function getSettings() {
  const { data } = await get('/api/admin/settings');
  return data;
}

export async function updateSettings(updates) {
  const { data } = await patch('/api/admin/settings', updates);
  return data;
}

// Audit
export async function getAuditLogs(params = {}) {
  const result = await get('/api/admin/audit-logs', { query: params });
  return { items: result.data, meta: result.meta };
}

// Notifications
export async function getNotifications(params = {}) {
  const result = await get('/api/admin/notifications', { query: params });
  return { items: result.data, meta: result.meta, unreadCount: result.meta?.unreadCount };
}

export async function broadcastNotification(payload) {
  const { data } = await post('/api/admin/notifications/broadcast', payload);
  return data;
}

// Legacy alias
export async function loadDashboard() {
  return getDashboard();
}

export async function getAnalyticsLegacy() {
  return getAnalytics({ period: 'month' });
}
