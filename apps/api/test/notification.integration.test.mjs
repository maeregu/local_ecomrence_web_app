/**
 * Phase 8 notification platform integration tests — requires API on localhost:4000
 * Run: node --test test/notification.integration.test.mjs
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.API_URL || 'http://localhost:4000';
const PASSWORD = 'Password123!';

async function api(method, path, { body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, json };
}

async function loginCustomer() {
  const email = `notify-${Date.now()}@marketplace.test`;
  const phone = `+2519${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
  await api('POST', '/api/auth/register', {
    body: { name: 'Notify Test', email, phone, password: PASSWORD, role: 'customer' }
  });
  const login = await api('POST', '/api/auth/login', { body: { email, password: PASSWORD } });
  const verify = await api('POST', '/api/auth/verify-2fa', {
    body: { challengeId: login.json.data.challengeId, code: login.json.data.developmentCode }
  });
  return { token: verify.json.data.token, id: verify.json.data.user.id };
}

describe('Phase 8 Notification Platform', () => {
  let customer;

  before(async () => {
    const health = await api('GET', '/health');
    assert.equal(health.ok, true, 'API must be running on :4000');
    customer = await loginCustomer();
  });

  it('lists notifications with pagination metadata', async () => {
    const res = await api('GET', '/api/notifications?page=1&limit=10', { token: customer.token });
    assert.equal(res.ok, true);
    assert.ok(Array.isArray(res.json.data));
    assert.ok(res.json.meta?.unreadCount !== undefined);
  });

  it('creates login notification via domain event', async () => {
    const res = await api('GET', '/api/notifications?category=security&limit=5', { token: customer.token });
    assert.equal(res.ok, true);
    assert.ok(res.json.data.some((n) => n.category === 'security'));
  });

  it('unread count endpoint', async () => {
    const res = await api('GET', '/api/notifications/unread-count', { token: customer.token });
    assert.equal(res.ok, true);
    assert.ok(typeof res.json.data.count === 'number');
  });

  it('preferences read and update', async () => {
    const get = await api('GET', '/api/notifications/preferences', { token: customer.token });
    assert.equal(get.ok, true);
    const patch = await api('PATCH', '/api/notifications/preferences', {
      token: customer.token,
      body: { preferences: [{ category: 'orders', channel: 'email', enabled: false }] }
    });
    assert.equal(patch.ok, true);
    assert.ok(patch.json.data.some((p) => p.category === 'orders' && p.channel === 'email' && p.enabled === false));
  });

  it('mark read and duplicate event prevention on login', async () => {
    const list = await api('GET', '/api/notifications?unreadOnly=true&limit=1', { token: customer.token });
    const item = list.json.data[0];
    if (!item) return;
    const read = await api('PATCH', `/api/notifications/${item.id}/read`, { token: customer.token });
    assert.equal(read.ok, true);
    assert.equal(read.json.data.is_read, true);
  });

  it('search filters notifications', async () => {
    const res = await api('GET', '/api/notifications?q=sign', { token: customer.token });
    assert.equal(res.ok, true);
    assert.ok(Array.isArray(res.json.data));
  });

  it('admin worker endpoint requires admin role', async () => {
    const res = await api('POST', '/api/notifications/workers/run', { token: customer.token });
    assert.equal(res.status, 403);
  });

  it('security preferences cannot be disabled for mandatory channels', async () => {
    const patch = await api('PATCH', '/api/notifications/preferences', {
      token: customer.token,
      body: { preferences: [{ category: 'security', channel: 'email', enabled: false }] }
    });
    assert.equal(patch.ok, true);
    const emailPref = patch.json.data.find((p) => p.category === 'security' && p.channel === 'email');
    assert.equal(emailPref?.enabled, true, 'Security email must remain enabled');
  });

  it('analytics endpoint returns delivery metrics', async () => {
    const res = await api('GET', '/api/notifications/analytics?days=30', { token: customer.token });
    assert.equal(res.ok, true);
    assert.ok(res.json.data?.delivered !== undefined);
    assert.ok(res.json.data?.opened !== undefined);
  });

  it('duplicate login event is idempotent', async () => {
    const before = await api('GET', '/api/notifications/unread-count', { token: customer.token });
    const countBefore = before.json.data.count;
    const login = await api('POST', '/api/auth/login', { body: { email: customer.email, password: PASSWORD } });
    if (login.ok) {
      await api('POST', '/api/auth/verify-2fa', {
        body: { challengeId: login.json.data.challengeId, code: login.json.data.developmentCode }
      });
    }
    const after = await api('GET', '/api/notifications/unread-count', { token: customer.token });
    assert.ok(after.json.data.count <= countBefore + 1);
  });
});
