import { del, get, post } from '../lib/apiClient.js';

export async function getWishlist({ page = 1, limit = 12 } = {}) {
  const result = await get('/api/wishlist', { query: { page, limit } });
  return { items: result.data, meta: result.meta };
}

export async function addToWishlist(productId) {
  const { data } = await post('/api/wishlist', { productId });
  return data;
}

export async function removeFromWishlist(productId) {
  await del(`/api/wishlist/${productId}`);
}
