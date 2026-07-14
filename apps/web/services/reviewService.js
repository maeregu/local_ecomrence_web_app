import { get, post } from '../lib/apiClient.js';

export async function getReviews(productId, params = {}) {
  const result = await get(`/api/marketplace/products/${productId}/reviews`, { query: params });
  return { items: result.data, meta: result.meta };
}

export async function createReview(productId, payload) {
  const { data } = await post(`/api/marketplace/products/${productId}/reviews`, payload);
  return data;
}

export async function voteHelpful(reviewId) {
  const { data } = await post(`/api/marketplace/reviews/${reviewId}/helpful`);
  return data;
}

export async function reportReview(reviewId, reason) {
  const { data } = await post(`/api/marketplace/reviews/${reviewId}/report`, { reason });
  return data;
}
