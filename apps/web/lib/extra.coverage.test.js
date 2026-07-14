import { describe, it, expect, beforeEach, vi } from 'vitest';
import { formatEtb } from './format.js';

describe('formatEtb local', () => {
  it('formats amounts', () => {
    expect(formatEtb(1500).replace(/[^\d]/g, '')).toMatch(/1500/);
    expect(formatEtb(null).replace(/[^\d]/g, '')).toMatch(/0/);
  });
});

describe('guestCart ssr and invalid json', () => {
  it('returns empty without window', async () => {
    vi.resetModules();
    const g = await import('./guestCart.js');
    const prev = globalThis.window;
    // jsdom always has window; exercise catch path via bad JSON
    localStorage.setItem('mekelle_guest_cart', '{bad');
    expect(g.readGuestCart()).toEqual([]);
    g.writeGuestCart([]);
    expect(localStorage.getItem('mekelle_guest_cart')).toBeNull();
    globalThis.window = prev;
  });
});

describe('dashboardCache expiry', () => {
  it('expires entries', async () => {
    const { setCached, getCached } = await import('./dashboardCache.js');
    setCached('soon', 1, 1);
    await new Promise((r) => setTimeout(r, 5));
    expect(getCached('soon')).toBeNull();
    expect(getCached('missing')).toBeNull();
  });
});

describe('token edge cases', () => {
  beforeEach(() => {
    vi.resetModules();
    const store = {};
    globalThis.localStorage = {
      getItem: (k) => store[k] ?? null,
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; }
    };
    globalThis.atob = (s) => Buffer.from(s, 'base64').toString('binary');
  });

  it('handles invalid tokens and expiry', async () => {
    const mod = await import('./token.js');
    expect(mod.decodeJWT(null)).toBeNull();
    expect(mod.decodeJWT('nodots')).toBeNull();
    expect(mod.decodeJWT('a.!!! .c')).toBeNull();
    mod.saveToken('');
    expect(mod.getToken()).toBeNull();
    const expired = Buffer.from(JSON.stringify({ exp: 1 })).toString('base64url');
    mod.saveToken(`h.${expired}.s`);
    expect(mod.isLoggedIn()).toBe(false);
    const noExp = Buffer.from(JSON.stringify({ role: 'admin' })).toString('base64url');
    mod.saveToken(`h.${noExp}.s`);
    expect(mod.isLoggedIn()).toBe(true);
  });
});
