const STORAGE_KEY = 'mekelle_checkout_idempotency';

export function getCheckoutIdempotencyKey() {
  if (typeof window === 'undefined') return '';
  let key = sessionStorage.getItem(STORAGE_KEY);
  if (!key) {
    key = crypto.randomUUID();
    sessionStorage.setItem(STORAGE_KEY, key);
  }
  return key;
}

export function clearCheckoutIdempotencyKey() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(STORAGE_KEY);
}
