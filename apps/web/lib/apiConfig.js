const DEFAULT_INTERNAL_API_URL = 'http://127.0.0.1:4000';

function normalizeBaseUrl(value) {
  return value ? String(value).replace(/\/$/, '') : '';
}

export function getInternalApiUrl() {
  return normalizeBaseUrl(
    process.env.API_INTERNAL_URL
      || process.env.NEXT_PUBLIC_API_URL
      || DEFAULT_INTERNAL_API_URL
  ) || DEFAULT_INTERNAL_API_URL;
}

export function getBrowserApiUrl() {
  const configured = normalizeBaseUrl(process.env.NEXT_PUBLIC_API_URL);
  if (configured) return configured;
  return '';
}

export function getServerApiUrl() {
  return getInternalApiUrl();
}

export function resolveApiBaseUrl({ server = false } = {}) {
  if (server || typeof window === 'undefined') {
    return getServerApiUrl();
  }
  return getBrowserApiUrl();
}
