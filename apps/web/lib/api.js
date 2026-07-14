import { serverRequest } from './apiClient.js';

export { API_URL } from './apiClient.js';
export { formatEtb } from './format.js';

export async function api(path, options = {}) {
  const { data } = await serverRequest(path, options);
  return data;
}
