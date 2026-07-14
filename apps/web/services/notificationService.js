import { del, get, patch, post } from '../lib/apiClient.js';

export async function getNotifications({ page = 1, limit = 20, category, q, archived, unreadOnly } = {}) {
  const result = await get('/api/notifications', {
    query: { page, limit, category, q, archived, unreadOnly }
  });
  return { items: result.data, meta: result.meta };
}

export async function getUnreadCount() {
  const { data } = await get('/api/notifications/unread-count');
  return data.count;
}

export async function markNotificationRead(id) {
  const { data } = await patch(`/api/notifications/${id}/read`);
  return data;
}

export async function markNotificationUnread(id) {
  const { data } = await patch(`/api/notifications/${id}/unread`);
  return data;
}

export async function markAllNotificationsRead() {
  const { data } = await post('/api/notifications/read-all');
  return data;
}

export async function archiveNotification(id) {
  const { data } = await patch(`/api/notifications/${id}/archive`);
  return data;
}

export async function deleteNotification(id) {
  const { data } = await del(`/api/notifications/${id}`);
  return data;
}

export async function getPreferences() {
  const { data } = await get('/api/notifications/preferences');
  return data;
}

export async function updatePreferences(preferences) {
  const { data } = await patch('/api/notifications/preferences', { preferences });
  return data;
}

export async function registerPushToken(payload) {
  const { data } = await post('/api/notifications/push/register', payload);
  return data;
}
