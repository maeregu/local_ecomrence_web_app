import { getBrowserApiUrl, getServerApiUrl, resolveApiBaseUrl } from './apiConfig.js';
import { getToken } from './token.js';
import { getClientLocale } from './locale.js';

const DEFAULT_TIMEOUT_MS = 30_000;

export class ApiError extends Error {
  constructor(message, { status = 0, data = null, code = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.code = code;
  }
}

export class NetworkError extends Error {
  constructor(message) {
    super(message || 'Unable to reach the server. Check your connection and try again.');
    this.name = 'NetworkError';
  }
}

function resolveBaseUrl({ server = false } = {}) {
  return resolveApiBaseUrl({ server });
}

function buildUrl(path, query, { server = false } = {}) {
  const base = resolveBaseUrl({ server });
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const origin = base || (typeof window !== 'undefined'
    ? window.location.origin
    : (process.env.NEXT_PUBLIC_SITE_URL || 'http://127.0.0.1:3000'));
  const url = path.startsWith('http')
    ? new URL(path)
    : new URL(normalizedPath, origin);
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') return;
      if (Array.isArray(value)) {
        value.forEach((item) => url.searchParams.append(key, String(item)));
        return;
      }
      url.searchParams.set(key, String(value));
    });
  }
  return url.toString();
}

function isFormData(body) {
  return typeof FormData !== 'undefined' && body instanceof FormData;
}

function dispatchApiEvent(name, detail) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

async function parseBody(response) {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json().catch(() => ({}));
  }
  const text = await response.text().catch(() => '');
  return text ? { data: text } : {};
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function request(path, options = {}) {
  const {
    method = 'GET',
    body,
    query,
    headers = {},
    auth = true,
    timeout = DEFAULT_TIMEOUT_MS,
    cache = 'no-store',
    retry = 0,
    retryDelay = 1000,
    signal: externalSignal
  } = options;

  let attempt = 0;
  const maxAttempts = retry + 1;

  while (attempt < maxAttempts) {
    attempt += 1;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    const abortExternal = () => controller.abort();
    externalSignal?.addEventListener('abort', abortExternal);

    try {
      const nextHeaders = { ...headers };
      if (typeof window !== 'undefined') {
        nextHeaders['Accept-Language'] = nextHeaders['Accept-Language'] || getClientLocale();
      }
      if (auth) {
        const token = getToken();
        if (token) nextHeaders.Authorization = `Bearer ${token}`;
      }

      let payload = body;
      if (body !== undefined && body !== null && !isFormData(body)) {
        nextHeaders['Content-Type'] = nextHeaders['Content-Type'] || 'application/json';
        payload = JSON.stringify(body);
      }

      const response = await fetch(buildUrl(path, query, { server: false }), {
        method,
        headers: nextHeaders,
        body: payload,
        cache,
        signal: controller.signal
      });

      const parsed = response.status === 204 ? {} : await parseBody(response);
      const data = parsed?.data ?? parsed;
      const result = {
        data,
        meta: parsed?.meta ?? null,
        strategy: parsed?.strategy ?? null,
        collection: parsed?.collection ?? null,
        status: response.status,
        ok: response.ok,
        headers: response.headers
      };

      if (!response.ok) {
        const message = parsed?.error || data?.error || `Request failed with status ${response.status}`;
        const code = parsed?.code || data?.code || null;
        const error = new ApiError(message, { status: response.status, data, code });

        if (response.status === 401 && auth) {
          dispatchApiEvent('api:unauthorized', { error });
        }
        if (response.status === 403 && code !== 'VENDOR_NOT_APPROVED' && !/not approved yet/i.test(message)) {
          dispatchApiEvent('api:forbidden', { error });
        }

        throw error;
      }

      return result;
    } catch (error) {
      const isAbort = error?.name === 'AbortError';
      const isNetwork = error instanceof TypeError || isAbort;
      const shouldRetry = attempt < maxAttempts && (isNetwork || error instanceof NetworkError);

      if (shouldRetry) {
        await sleep(retryDelay * attempt);
        continue;
      }

      if (isAbort) {
        throw new NetworkError('Request timed out. Please try again.');
      }
      if (isNetwork) {
        dispatchApiEvent('api:network', { error });
        throw new NetworkError();
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', abortExternal);
    }
  }

  throw new NetworkError();
}

export function get(path, options = {}) {
  return request(path, { ...options, method: 'GET' });
}

export function post(path, body, options = {}) {
  return request(path, { ...options, method: 'POST', body });
}

export function put(path, body, options = {}) {
  return request(path, { ...options, method: 'PUT', body });
}

export function patch(path, body, options = {}) {
  return request(path, { ...options, method: 'PATCH', body });
}

export function del(path, options = {}) {
  return request(path, { ...options, method: 'DELETE' });
}

export async function serverRequest(path, options = {}) {
  const url = buildUrl(path, options.query, { server: true });
  const nextHeaders = { ...(options.headers || {}) };
  let payload = options.body;

  if (payload !== undefined && payload !== null && !isFormData(payload)) {
    nextHeaders['Content-Type'] = nextHeaders['Content-Type'] || 'application/json';
    payload = JSON.stringify(payload);
  }

  const response = await fetch(url, {
    method: options.method || 'GET',
    headers: nextHeaders,
    body: payload,
    cache: options.cache ?? 'no-store',
    next: options.next
  });

  const parsed = await parseBody(response);
  const data = parsed?.data ?? parsed;

  if (!response.ok) {
    throw new ApiError(parsed?.error || data?.error || 'Request failed', {
      status: response.status,
      data
    });
  }

  return {
    data,
    meta: parsed?.meta ?? null,
    collection: parsed?.collection ?? null,
    strategy: parsed?.strategy ?? null,
    status: response.status,
    ok: true,
    headers: response.headers
  };
}

export { getBrowserApiUrl as API_URL, getServerApiUrl as SERVER_API_URL } from './apiConfig.js';
