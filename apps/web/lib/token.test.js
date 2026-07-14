import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('token helpers', () => {
  beforeEach(() => {
    vi.resetModules();
    const store = {};
    globalThis.window = globalThis;
    globalThis.localStorage = {
      getItem: (k) => store[k] ?? null,
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; }
    };
    globalThis.atob = (s) => Buffer.from(s, 'base64').toString('binary');
  });

  it('stores and reads bearer token', async () => {
    const { saveToken, getToken, removeToken, isLoggedIn } = await import('./token.js');
    expect(getToken()).toBeNull();
    saveToken('abc.def.ghi');
    expect(getToken()).toBe('abc.def.ghi');
    expect(isLoggedIn()).toBe(true);
    removeToken();
    expect(getToken()).toBeNull();
    expect(isLoggedIn()).toBe(false);
  });

  it('decodes JWT payload role', async () => {
    const { decodeJWT, getTokenRole, saveToken } = await import('./token.js');
    const payload = Buffer.from(JSON.stringify({ role: 'customer', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
    const token = `hdr.${payload}.sig`;
    saveToken(token);
    expect(decodeJWT(token).role).toBe('customer');
    expect(getTokenRole()).toBe('customer');
  });
});
