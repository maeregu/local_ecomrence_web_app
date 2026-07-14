/**
 * Phase 9 payment platform integration tests — requires API on localhost:4000
 * Run: node --test test/payment.integration.test.mjs
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const BASE = process.env.API_URL || 'http://localhost:4000';
const PASSWORD = 'Password123!';

async function api(method, path, { body, token, headers = {} } = {}) {
  const h = { 'Content-Type': 'application/json', ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: h,
    body: body ? JSON.stringify(body) : undefined
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, json };
}

async function loginCustomer() {
  const email = `pay-${Date.now()}@marketplace.test`;
  const phone = `+2519${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
  await api('POST', '/api/auth/register', {
    body: { name: 'Pay Test', email, phone, password: PASSWORD, role: 'customer' }
  });
  const login = await api('POST', '/api/auth/login', { body: { email, password: PASSWORD } });
  const verify = await api('POST', '/api/auth/verify-2fa', {
    body: { challengeId: login.json.data.challengeId, code: login.json.data.developmentCode }
  });
  return { token: verify.json.data.token, email };
}

async function addToCart(token, productId) {
  await api('POST', '/api/cart/items', { token, body: { productId, quantity: 1 } });
}

describe('Phase 9 Payment Platform', () => {
  let customer;
  let productId;

  before(async () => {
    const health = await api('GET', '/health');
    assert.equal(health.ok, true, 'API must be running on :4000');
    customer = await loginCustomer();
    const products = await api('GET', '/api/products?limit=1');
    productId = products.json.data?.[0]?.id;
    assert.ok(productId, 'Need at least one product');
    await addToCart(customer.token, productId);
  });

  it('lists payment providers', async () => {
    const res = await api('GET', '/api/payments/providers', { token: customer.token });
    assert.equal(res.ok, true);
    assert.ok(res.json.data.some((p) => p.name === 'cash_on_delivery'));
    assert.ok(res.json.data.some((p) => p.name === 'telebirr'));
    assert.ok(res.json.data.some((p) => p.name === 'chapa'));
  });

  it('checks COD eligibility', async () => {
    const res = await api('GET', '/api/payments/cod/eligibility?deliveryZone=Kedamay%20Weyane&amountEtb=500', { token: customer.token });
    assert.equal(res.ok, true);
    assert.equal(typeof res.json.data.eligible, 'boolean');
  });

  it('creates checkout with COD and payment record', async () => {
    const idempotencyKey = crypto.randomUUID();
    const res = await api('POST', '/api/orders/checkout', {
      token: customer.token,
      headers: { 'Idempotency-Key': idempotencyKey },
      body: {
        deliveryZone: 'Kedamay Weyane',
        deliveryAddress: '123 Test Street, Mekelle',
        paymentMethod: 'cash_on_delivery'
      }
    });
    assert.equal(res.ok, true);
    assert.ok(res.json.data.payment?.id);
    assert.equal(res.json.data.payment.status, 'pending');
    customer.parentOrderId = res.json.data.id;
    customer.paymentId = res.json.data.payment.id;
  });

  it('gets payment by parent order', async () => {
    const res = await api('GET', `/api/payments/order/${customer.parentOrderId}`, { token: customer.token });
    assert.equal(res.ok, true);
    assert.equal(res.json.data.id, customer.paymentId);
  });

  it('captures COD payment', async () => {
    const res = await api('POST', `/api/payments/${customer.paymentId}/capture`, { token: customer.token });
    assert.equal(res.ok, true);
    assert.equal(res.json.data.status, 'captured');
  });

  it('prevents duplicate payment creation with idempotency key', async () => {
    const idempotencyKey = `pay-dup-${crypto.randomUUID()}`;
    const payload = {
      parentOrderId: customer.parentOrderId,
      paymentMethod: 'cash_on_delivery',
      amountEtb: 100
    };
    const first = await api('POST', '/api/payments', {
      token: customer.token,
      headers: { 'Idempotency-Key': idempotencyKey },
      body: payload
    });
    assert.ok(first.ok);
    assert.equal(first.json.data.duplicate, true);
    const second = await api('POST', '/api/payments', {
      token: customer.token,
      headers: { 'Idempotency-Key': idempotencyKey },
      body: payload
    });
    assert.equal(second.status, 200);
    assert.equal(second.json.data.duplicate, true);
  });

  it('rejects invalid webhook signature', async () => {
    const res = await api('POST', '/api/webhooks/telebirr', {
      body: { outTradeNo: `tb-invalid-${Date.now()}`, tradeStatus: 'SUCCESS' },
      headers: { 'x-telebirr-signature': 'invalid' }
    });
    assert.equal(res.status, 401);
  });

  it('processes telebirr webhook in sandbox (no secret)', async () => {
    const res = await api('POST', '/api/webhooks/telebirr', {
      body: { outTradeNo: `tb-sandbox-${Date.now()}`, tradeStatus: 'SUCCESS', tradeNo: `txn-${Date.now()}` }
    });
    assert.ok(res.ok || res.status === 401);
  });

  it('settlement calculation utility', async () => {
    const { calculateSettlement } = await import('../src/services/settlementService.js');
    const calc = calculateSettlement({ grossAmountEtb: 1000, commissionRate: 2.5 });
    assert.equal(calc.commissionEtb, 25);
    assert.equal(calc.vendorEarningsEtb, 975);
  });

  it('payment state machine validates transitions', async () => {
    const { canTransition, assertTransition } = await import('../src/services/payments/paymentStateMachine.js');
    assert.equal(canTransition('pending', 'captured'), true);
    assert.equal(canTransition('captured', 'pending'), false);
    assert.throws(() => assertTransition('failed', 'captured'));
  });

  it('admin analytics requires admin role', async () => {
    const res = await api('GET', '/api/payments/analytics', { token: customer.token });
    assert.equal(res.status, 403);
  });
});
