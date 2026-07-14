import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('checkoutIdempotency', () => {
  beforeEach(() => {
    vi.resetModules();
    const store = {};
    globalThis.window = globalThis;
    globalThis.sessionStorage = {
      getItem: (k) => store[k] ?? null,
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; }
    };
    Object.defineProperty(globalThis, 'crypto', {
      value: { randomUUID: () => 'uuid-fixed-test' },
      configurable: true
    });
  });

  it('creates and reuses idempotency key', async () => {
    const mod = await import('./checkoutIdempotency.js');
    const a = mod.getCheckoutIdempotencyKey();
    const b = mod.getCheckoutIdempotencyKey();
    expect(a).toBe('uuid-fixed-test');
    expect(b).toBe(a);
    mod.clearCheckoutIdempotencyKey();
    Object.defineProperty(globalThis, 'crypto', {
      value: { randomUUID: () => 'uuid-2' },
      configurable: true
    });
    expect(mod.getCheckoutIdempotencyKey()).toBe('uuid-2');
  });
});
