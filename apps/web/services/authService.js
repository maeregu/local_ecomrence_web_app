import { get, patch, post } from '../lib/apiClient.js';
import { removeToken, saveToken } from '../lib/token.js';

export async function login(credentials) {
  const { data } = await post('/api/auth/login', credentials, { auth: false });
  if (data.token) saveToken(data.token);
  return data;
}

export async function register(payload) {
  const { data } = await post('/api/auth/register', payload, { auth: false });
  saveToken(data.token);
  return data;
}

export async function verify2FA({ challengeId, code }) {
  const { data } = await post('/api/auth/verify-2fa', { challengeId, code }, { auth: false });
  saveToken(data.token);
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

export async function refreshProfile() {
  return getProfile();
}

export function logoutLocal() {
  removeToken();
}

export async function logout() {
  try {
    await post('/api/auth/logout');
  } catch {
    // Clear local session even if server call fails.
  }
  removeToken();
}
