import { del, get, patch, post, request } from '../lib/apiClient.js';

export async function getDashboard() {
  const { data } = await get('/api/customer/dashboard');
  return data;
}

export async function getProfile() {
  const { data } = await get('/api/auth/me');
  return data;
}

export async function updateProfile(payload) {
  const { data } = await patch('/api/auth/me', payload);
  return data;
}

export async function uploadProfilePicture(file) {
  const formData = new FormData();
  formData.append('avatar', file);
  const { data } = await request('/api/customer/profile/avatar', {
    method: 'POST',
    body: formData
  });
  return data;
}

export async function changePassword({ currentPassword, newPassword }) {
  const { data } = await post('/api/customer/security/change-password', {
    currentPassword,
    newPassword
  });
  return data;
}

export async function getAddresses() {
  const { data } = await get('/api/customer/addresses');
  return data;
}

export async function addAddress(payload) {
  const { data } = await post('/api/customer/addresses', payload);
  return data;
}

export async function updateAddress(id, payload) {
  const { data } = await patch(`/api/customer/addresses/${id}`, payload);
  return data;
}

export async function deleteAddress(id) {
  await del(`/api/customer/addresses/${id}`);
}

export async function setDefaultAddress(id) {
  const { data } = await post(`/api/customer/addresses/${id}/default`);
  return data;
}

export async function getNotifications({ page = 1, limit = 20, category } = {}) {
  const result = await get('/api/customer/notifications', { query: { page, limit, category } });
  return { items: result.data, meta: result.meta };
}

export async function markNotificationRead(id) {
  const { data } = await patch(`/api/customer/notifications/${id}/read`);
  return data;
}

export async function markAllNotificationsRead() {
  const { data } = await post('/api/customer/notifications/read-all');
  return data;
}

export async function getRecentlyViewed() {
  const { data } = await get('/api/customer/recently-viewed');
  return data;
}

export async function recordProductView(productId) {
  await post('/api/customer/recently-viewed', { productId });
}

export async function clearRecentlyViewed() {
  await del('/api/customer/recently-viewed');
}

export async function getSettings() {
  const { data } = await get('/api/customer/settings');
  return data;
}

export async function updateSettings(payload) {
  const { data } = await patch('/api/customer/settings', payload);
  return data;
}

export async function getSecurityOverview() {
  const { data } = await get('/api/customer/security');
  return data;
}

export async function logoutAllDevices() {
  const { data } = await post('/api/customer/security/logout-all');
  return data;
}
