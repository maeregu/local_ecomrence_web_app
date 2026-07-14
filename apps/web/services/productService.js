import { get } from '../lib/apiClient.js';
import { serverRequest } from '../lib/apiClient.js';

export async function getProducts(params = {}) {
  const result = await get('/api/products', { query: params });
  return { items: result.data, meta: result.meta };
}

export async function getProductsServer(queryString) {
  const result = await serverRequest(`/api/products?${queryString}`);
  return { items: result.data || [], meta: result.meta || {} };
}

export async function getProduct(slug) {
  const { data } = await get(`/api/products/${slug}`);
  return data;
}

export async function getCategories() {
  const { data } = await get('/api/products/categories');
  return data;
}

export async function getProductServer(slug) {
  const { data } = await serverRequest(`/api/products/${slug}`);
  return data;
}

export async function getCategoriesServer() {
  const { data } = await serverRequest('/api/products/categories');
  return data;
}
