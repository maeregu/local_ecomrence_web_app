import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('apiClient request', () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.NEXT_PUBLIC_API_URL = 'http://api.test';
    globalThis.fetch = vi.fn();
    const store = {};
    globalThis.window = globalThis;
    globalThis.localStorage = {
      getItem: (k) => store[k] ?? null,
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; }
    };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('get/post/put/patch/del happy path with auth token', async () => {
    const { saveToken } = await import('./token.js');
    saveToken('tok');
    fetch.mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ data: { ok: 1 }, meta: { page: 1 } })
    });
    const api = await import('./apiClient.js');
    const g = await api.get('/x', { query: { a: 1, b: '', c: null, tags: ['t1', 't2'] } });
    expect(g.data.ok).toBe(1);
    expect(g.meta.page).toBe(1);
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');

    fetch.mockResolvedValue({
      ok: true,
      status: 201,
      headers: { get: () => 'application/json' },
      json: async () => ({ data: { id: 2 } })
    });
    await api.post('/y', { a: 1 });
    await api.put('/z', { a: 2 });
    await api.patch('/p', { a: 3 });
    await api.del('/d');
    expect(fetch).toHaveBeenCalled();
  });

  it('handles 204 and text body', async () => {
    fetch.mockResolvedValue({
      ok: true,
      status: 204,
      headers: { get: () => '' }
    });
    const api = await import('./apiClient.js');
    const r = await api.get('/empty');
    expect(r.status).toBe(204);

    fetch.mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'text/plain' },
      text: async () => 'hello'
    });
    const t = await api.get('/text');
    expect(t.data).toBe('hello');
  });

  it('throws ApiError and dispatches unauthorized/forbidden', async () => {
    const events = [];
    window.addEventListener('api:unauthorized', (e) => events.push(e.type));
    window.addEventListener('api:forbidden', (e) => events.push(e.type));
    const api = await import('./apiClient.js');

    fetch.mockResolvedValue({
      ok: false,
      status: 401,
      headers: { get: () => 'application/json' },
      json: async () => ({ error: 'nope' })
    });
    await expect(api.get('/auth')).rejects.toMatchObject({ name: 'ApiError', status: 401 });

    fetch.mockResolvedValue({
      ok: false,
      status: 403,
      headers: { get: () => 'application/json' },
      json: async () => ({ error: 'forbidden' })
    });
    await expect(api.get('/forbid')).rejects.toMatchObject({ status: 403 });
    expect(events).toContain('api:unauthorized');
    expect(events).toContain('api:forbidden');
  });

  it('throws NetworkError on fetch failure', async () => {
    fetch.mockRejectedValue(new TypeError('failed'));
    const api = await import('./apiClient.js');
    await expect(api.get('/down')).rejects.toMatchObject({ name: 'NetworkError' });
  });

  it('retries then succeeds', async () => {
    fetch
      .mockRejectedValueOnce(new TypeError('fail'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({ data: { ok: true } })
      });
    const api = await import('./apiClient.js');
    const r = await api.get('/retry', { retry: 1, retryDelay: 1, auth: false });
    expect(r.data.ok).toBe(true);
  });

  it('serverRequest returns data and errors', async () => {
    fetch.mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ data: { s: 1 }, meta: { m: 1 } })
    });
    const api = await import('./apiClient.js');
    const ok = await api.serverRequest('/srv', { method: 'POST', body: { a: 1 } });
    expect(ok.data.s).toBe(1);
    fetch.mockResolvedValue({
      ok: false,
      status: 500,
      headers: { get: () => 'application/json' },
      json: async () => ({ error: 'bad' })
    });
    await expect(api.serverRequest('/bad')).rejects.toMatchObject({ status: 500 });
  });

  it('absolute urls and formdata body', async () => {
    fetch.mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ data: 1 })
    });
    const api = await import('./apiClient.js');
    const fd = new FormData();
    fd.append('f', '1');
    await api.post('http://api.test/upload', fd, { auth: false });
    expect(fetch.mock.calls.at(-1)[1].body).toBe(fd);
  });
});
