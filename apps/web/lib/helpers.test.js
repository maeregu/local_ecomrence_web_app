import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('guestCart', () => {
  beforeEach(() => {
    vi.resetModules();
    const store = {};
    globalThis.window = globalThis;
    globalThis.localStorage = {
      getItem: (k) => store[k] ?? null,
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; }
    };
  });

  it('reads empty cart by default', async () => {
    const { readGuestCart } = await import('./guestCart.js');
    expect(readGuestCart()).toEqual([]);
  });

  it('writes and clears items', async () => {
    const { writeGuestCart, readGuestCart, clearGuestCart, toGuestItem } = await import('./guestCart.js');
    const item = toGuestItem({ id: 'p1', name: 'Tea', slug: 'tea', price_etb: 10, stock: 5 }, 2);
    writeGuestCart([item]);
    expect(readGuestCart()).toHaveLength(1);
    expect(readGuestCart()[0].quantity).toBe(2);
    clearGuestCart();
    expect(readGuestCart()).toEqual([]);
  });
});

describe('dashboardCache', () => {
  it('sets, gets, and expires', async () => {
    const { setCached, getCached, invalidateCache, clearDashboardCache } = await import('./dashboardCache.js');
    setCached('dashboard:a', { ok: 1 }, 10_000);
    expect(getCached('dashboard:a')).toEqual({ ok: 1 });
    clearDashboardCache();
    expect(getCached('dashboard:a')).toBeNull();
    setCached('other:x', 1, 10_000);
    invalidateCache('other');
    expect(getCached('other:x')).toBeNull();
  });
});

describe('analytics', () => {
  it('notifies subscribers', async () => {
    const { trackEvent, onAnalyticsEvent, AnalyticsEvents } = await import('./analytics.js');
    const seen = [];
    const off = onAnalyticsEvent((name, payload) => seen.push({ name, payload }));
    trackEvent(AnalyticsEvents.PRODUCT_VIEWED, { id: 1 });
    expect(seen[0].name).toBe(AnalyticsEvents.PRODUCT_VIEWED);
    off();
  });
});
