import { del, get, patch, post } from '../lib/apiClient.js';

export async function searchAutocomplete(q) {
  const { data } = await get('/api/marketplace/search/autocomplete', { query: { q } });
  return data;
}

export async function getTrendingSearches() {
  const { data } = await get('/api/marketplace/search/trending');
  return data;
}

export async function getPopularProducts(location) {
  const { data } = await get('/api/marketplace/search/popular', { query: { location } });
  return data;
}

export async function getRecommendations(params = {}) {
  const { data, strategy } = await get('/api/marketplace/recommendations', { query: params });
  return { items: data, strategy };
}

export async function getCollections() {
  const { data } = await get('/api/marketplace/collections');
  return data;
}

export async function getCollection(slug, params = {}) {
  const result = await get(`/api/marketplace/collections/${slug}`, { query: params });
  return { items: result.data, collection: result.collection, meta: result.meta };
}

export async function getActivePromotions() {
  const { data } = await get('/api/marketplace/promotions');
  return data;
}

export async function validatePromotion(code, cartTotalEtb, options = {}) {
  const { data } = await post('/api/marketplace/promotions/validate', { code, cartTotalEtb, ...options });
  return data;
}

export async function resolvePromotions(payload) {
  const { data } = await post('/api/marketplace/promotions/resolve', payload);
  return data;
}

export async function trackEvent(eventType, payload = {}, sessionId) {
  await post('/api/marketplace/events', { eventType, payload, sessionId });
}

export async function getLoyalty() {
  const { data } = await get('/api/marketplace/loyalty');
  return data;
}

export async function getReferralCode() {
  const { data } = await get('/api/marketplace/referrals/code');
  return data;
}

export async function applyReferralCode(code) {
  const { data } = await post('/api/marketplace/referrals/apply', { code });
  return data;
}

// Wishlist collections
export async function getWishlistCollections() {
  const { data } = await get('/api/marketplace/wishlist/collections');
  return data;
}

export async function createWishlistCollection(name, isPublic = false) {
  const { data } = await post('/api/marketplace/wishlist/collections', { name, isPublic });
  return data;
}

export async function renameWishlistCollection(id, payload) {
  const { data } = await patch(`/api/marketplace/wishlist/collections/${id}`, payload);
  return data;
}

export async function deleteWishlistCollection(id) {
  const { data } = await del(`/api/marketplace/wishlist/collections/${id}`);
  return data;
}

export async function getWishlistCollectionItems(id) {
  const { data } = await get(`/api/marketplace/wishlist/collections/${id}/items`);
  return data;
}

export async function addToWishlistCollection(payload) {
  const { data } = await post('/api/marketplace/wishlist/collections/items', payload);
  return data;
}

export async function moveWishlistItem(payload) {
  const { data } = await post('/api/marketplace/wishlist/collections/move', payload);
  return data;
}

export async function removeWishlistItem(collectionId, productId) {
  const { data } = await del(`/api/marketplace/wishlist/collections/${collectionId}/items/${productId}`);
  return data;
}

export async function shareWishlistCollection(id) {
  const { data } = await post(`/api/marketplace/wishlist/collections/${id}/share`);
  return data;
}

export async function getSharedWishlist(token) {
  const result = await get(`/api/marketplace/wishlist/shared/${token}`);
  return { items: result.data, collection: result.collection };
}

export async function getWishlistAnalytics() {
  const { data } = await get('/api/marketplace/wishlist/analytics');
  return data;
}

// Messaging
export async function getConversations() {
  const { data } = await get('/api/marketplace/conversations');
  return data;
}

export async function getConversationMessages(id) {
  const result = await get(`/api/marketplace/conversations/${id}/messages`);
  return { messages: result.data, conversation: result.conversation };
}

export async function sendMessage(conversationId, body, attachment = null) {
  if (attachment) {
    const form = new FormData();
    form.append('body', body);
    form.append('attachment', attachment);
    const { data } = await post(`/api/marketplace/conversations/${conversationId}/messages`, form);
    return data;
  }
  const { data } = await post(`/api/marketplace/conversations/${conversationId}/messages`, { body });
  return data;
}

export async function createConversation(payload) {
  const { data } = await post('/api/marketplace/conversations', payload);
  return data;
}

export async function flagMessage(messageId, reason) {
  const { data } = await post(`/api/marketplace/messages/${messageId}/flag`, { reason });
  return data;
}

export async function uploadReviewMedia(files) {
  const form = new FormData();
  files.forEach((file) => form.append('media', file));
  const { data } = await post('/api/marketplace/reviews/media', form);
  return data;
}
