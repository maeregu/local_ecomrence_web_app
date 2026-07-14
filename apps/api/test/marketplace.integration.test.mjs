/**
 * Phase 7 marketplace integration tests — requires API on localhost:4000
 * Run: node --test test/marketplace.integration.test.mjs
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
  const email = `test-${Date.now()}@marketplace.test`;
  const phone = `+2519${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
  await api('POST', '/api/auth/register', {
    body: { name: 'Test User', email, phone, password: PASSWORD, role: 'customer' }
  });
  const login = await api('POST', '/api/auth/login', { body: { email, password: PASSWORD } });
  const verify = await api('POST', '/api/auth/verify-2fa', {
    body: { challengeId: login.json.data.challengeId, code: login.json.data.developmentCode }
  });
  return { token: verify.json.data.token, id: verify.json.data.user.id };
}

describe('Phase 7 Marketplace Intelligence', () => {
  let customer;

  before(async () => {
    const health = await api('GET', '/health');
    assert.equal(health.ok, true, 'API must be running on :4000');
    customer = await loginCustomer();
  });

  it('search: filters, sort, pagination', async () => {
    const res = await api('GET', '/api/products?q=food&sort=highest_rated&minRating=0&page=1&limit=5');
    assert.equal(res.ok, true);
    assert.ok(Array.isArray(res.json.data));
    assert.ok(res.json.meta?.total !== undefined);
  });

  it('search: autocomplete and trending', async () => {
    const auto = await api('GET', '/api/marketplace/search/autocomplete?q=te');
    assert.equal(auto.ok, true);
    assert.ok(Array.isArray(auto.json.data?.products));
    const trend = await api('GET', '/api/marketplace/search/trending');
    assert.equal(trend.ok, true);
    assert.ok(Array.isArray(trend.json.data));
  });

  it('recommendations: strategy metadata', async () => {
    const res = await api('GET', '/api/marketplace/recommendations?type=trending');
    assert.equal(res.ok, true);
    assert.ok(res.json.strategy);
    assert.ok(Array.isArray(res.json.data));
  });

  it('promotions: list and validate', async () => {
    const list = await api('GET', '/api/marketplace/promotions');
    assert.equal(list.ok, true);
    const validate = await api('POST', '/api/marketplace/promotions/validate', {
      body: { code: 'WELCOME10', cartTotalEtb: 500 }
    });
    assert.equal(validate.ok, true);
    assert.ok(validate.json.data?.valid !== undefined);
  });

  it('reviews: create, list, helpful vote', async () => {
    const products = await api('GET', '/api/products?limit=1');
    const productId = products.json.data[0]?.id;
    assert.ok(productId);
    const create = await api('POST', `/api/marketplace/products/${productId}/reviews`, {
      token: customer.token,
      body: { rating: 5, comment: 'Integration test review' }
    });
    assert.equal(create.ok, true);
    const list = await api('GET', `/api/marketplace/products/${productId}/reviews`);
    assert.equal(list.ok, true);
    assert.ok(list.json.meta?.averageRating !== undefined);
    const reviewId = list.json.data[0]?.id;
    if (reviewId) {
      const vote = await api('POST', `/api/marketplace/reviews/${reviewId}/helpful`, { token: customer.token });
      assert.equal(vote.ok, true);
    }
  });

  it('wishlist: collections', async () => {
    const res = await api('GET', '/api/marketplace/wishlist/collections', { token: customer.token });
    assert.equal(res.ok, true);
    assert.ok(Array.isArray(res.json.data));
  });

  it('messaging: conversation lifecycle', async () => {
    const products = await api('GET', '/api/products?limit=1');
    const vendorId = products.json.data[0]?.vendor_id;
    assert.ok(vendorId, 'need seeded product with vendor');
    const create = await api('POST', '/api/marketplace/conversations', {
      token: customer.token,
      body: { subject: 'Order inquiry', vendorId }
    });
    assert.equal(create.ok, true);
    const convId = create.json.data?.id;
    assert.ok(convId);
    const msg = await api('POST', `/api/marketplace/conversations/${convId}/messages`, {
      token: customer.token,
      body: { body: 'Hello vendor' }
    });
    assert.equal(msg.ok, true);
    const list = await api('GET', `/api/marketplace/conversations/${convId}/messages`, { token: customer.token });
    assert.equal(list.ok, true);
    assert.ok(list.json.data.length >= 1);
  });

  it('referrals: code and loyalty', async () => {
    const ref = await api('GET', '/api/marketplace/referrals/code', { token: customer.token });
    assert.equal(ref.ok, true);
    assert.ok(ref.json.data?.code);
    const loyalty = await api('GET', '/api/marketplace/loyalty', { token: customer.token });
    assert.equal(loyalty.ok, true);
    assert.ok(loyalty.json.data?.points !== undefined);
  });
});
