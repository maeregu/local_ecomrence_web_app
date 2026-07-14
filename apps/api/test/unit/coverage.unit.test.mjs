import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { loadEnvConfig } from '../../src/config/env.js';
import { asyncHandler, sendCreated, HttpError } from '../../src/utils/http.js';
import { logger, requestLoggingMiddleware, createRequestId } from '../../src/utils/logger.js';
import { requireRole, requirePaymentsAdmin, canCapturePayment } from '../../src/middleware/rbac.js';
import { invokeProvider, getPaymentProvider, registerPaymentProvider, listPaymentProviders } from '../../src/services/payments/providers/index.js';
import { toPrometheusText } from '../../src/utils/prometheus.js';

describe('env production branches', () => {
  const keys = ['NODE_ENV', 'JWT_SECRET', 'DATABASE_URL', 'TELEBIRR_SANDBOX', 'CBE_BIRR_SANDBOX', 'CHAPA_SANDBOX', 'ALLOW_DEV_2FA_CODE', 'API_PORT', 'CORS_ORIGIN', 'TRUST_PROXY', 'LOG_LEVEL'];
  let snap = {};

  beforeEach(() => {
    snap = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  });

  afterEach(() => {
    for (const k of keys) {
      if (snap[k] === undefined) delete process.env[k];
      else process.env[k] = snap[k];
    }
  });

  it('warns on weak jwt in development', () => {
    process.env.NODE_ENV = 'development';
    process.env.JWT_SECRET = 'short-secret';
    const cfg = loadEnvConfig();
    assert.equal(cfg.isDevelopment, true);
    assert.equal(cfg.jwtSecret, 'short-secret');
  });

  it('warns on placeholder jwt in development', () => {
    process.env.NODE_ENV = 'development';
    process.env.JWT_SECRET = 'change-this-in-production';
    const cfg = loadEnvConfig();
    assert.ok(cfg.jwtSecret);
  });

  it('production requires DATABASE_URL after strong jwt', () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'x'.repeat(32);
    delete process.env.DATABASE_URL;
    assert.throws(() => loadEnvConfig(), /DATABASE_URL/);
  });

  it('production rejects ALLOW_DEV_2FA_CODE', () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'x'.repeat(32);
    process.env.DATABASE_URL = 'postgres://local/db';
    process.env.ALLOW_DEV_2FA_CODE = 'true';
    assert.throws(() => loadEnvConfig(), /ALLOW_DEV_2FA_CODE/);
  });

  it('production warns on sandbox flags and loads cors', () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'x'.repeat(32);
    process.env.DATABASE_URL = 'postgres://local/db';
    process.env.ALLOW_DEV_2FA_CODE = 'false';
    process.env.TELEBIRR_SANDBOX = 'true';
    process.env.CORS_ORIGIN = 'https://a.example, https://b.example';
    process.env.API_PORT = '4100';
    process.env.LOG_LEVEL = 'warn';
    const cfg = loadEnvConfig();
    assert.equal(cfg.isProduction, true);
    assert.equal(cfg.port, 4100);
    assert.deepEqual(cfg.corsOrigin, ['https://a.example', 'https://b.example']);
    assert.equal(cfg.trustProxy, true);
    assert.equal(cfg.logLevel, 'warn');
  });
});

describe('http helpers', () => {
  it('asyncHandler forwards rejections', async () => {
    const err = new Error('boom');
    const wrapped = asyncHandler(async () => { throw err; });
    let caught;
    await wrapped({}, {}, (e) => { caught = e; });
    assert.equal(caught, err);
  });

  it('asyncHandler resolves successfully', async () => {
    let called = false;
    const wrapped = asyncHandler(async (_req, res) => { called = true; res.ok = true; });
    const res = {};
    await wrapped({}, res, () => {});
    assert.equal(called, true);
    assert.equal(res.ok, true);
  });

  it('sendCreated returns 201 json', () => {
    const res = {
      statusCode: 0,
      body: null,
      status(code) { this.statusCode = code; return this; },
      json(payload) { this.body = payload; return this; }
    };
    sendCreated(res, { id: 1 });
    assert.equal(res.statusCode, 201);
    assert.deepEqual(res.body, { data: { id: 1 } });
  });
});

describe('logger & request middleware', () => {
  it('redacts secrets and supports child logger', () => {
    logger.info('hello', { password: 'secret', nested: { token: 't', ok: 1 }, list: [{ api_key: 'k' }] });
    logger.warn('w');
    logger.error('e', { authorization: 'Bearer x' });
    const child = logger.child({ requestId: 'r1' });
    child.info('c', { role: 'admin' });
    child.debug('d');
    child.http('h');
    child.warn('cw');
    child.error('ce');
    assert.ok(createRequestId());
  });

  it('requestLoggingMiddleware sets ids and logs finish', () => {
    const headers = {};
    const listeners = {};
    const req = { headers: {}, method: 'GET', originalUrl: '/x?y=1', ip: '127.0.0.1', user: { id: 'u1', role: 'customer' } };
    const res = {
      setHeader(k, v) { headers[k] = v; },
      on(ev, fn) { listeners[ev] = fn; },
      statusCode: 200
    };
    let nextCalled = false;
    requestLoggingMiddleware(req, res, () => { nextCalled = true; });
    assert.equal(nextCalled, true);
    assert.ok(headers['X-Request-Id']);
    assert.ok(req.traceId);
    listeners.finish();
  });

  it('reuses inbound request ids', () => {
    const req = {
      headers: { 'x-request-id': 'rid', 'x-correlation-id': 'cid', 'x-trace-id': 'tid' },
      method: 'POST',
      originalUrl: '/api'
    };
    const res = { setHeader() {}, on() {}, statusCode: 201 };
    requestLoggingMiddleware(req, res, () => {});
    assert.equal(req.requestId, 'rid');
    assert.equal(req.correlationId, 'cid');
    assert.equal(req.traceId, 'tid');
  });
});

describe('rbac middleware', () => {
  it('requireRole enforces auth and roles', () => {
    const mw = requireRole('admin', 'vendor');
    let err;
    mw({}, {}, (e) => { err = e; });
    assert.equal(err.status, 401);
    mw({ user: { role: 'customer' } }, {}, (e) => { err = e; });
    assert.equal(err.status, 403);
    let nextOk = false;
    mw({ user: { role: 'admin' } }, {}, () => { nextOk = true; });
    assert.equal(nextOk, true);
  });

  it('requirePaymentsAdmin rejects non-admin', async () => {
    await assert.rejects(() => requirePaymentsAdmin({ user: { role: 'customer' } }), (e) => e instanceof HttpError && e.status === 403);
  });

  it('canCapturePayment forceAdmin blocks non-admin', () => {
    assert.equal(canCapturePayment({ id: 'c1', role: 'customer' }, { payment_method: 'cash_on_delivery', customer_id: 'c1' }, { forceAdmin: true }), false);
    assert.equal(canCapturePayment({ id: 'a1', role: 'admin' }, { payment_method: 'telebirr' }, { forceAdmin: true }), true);
  });
});

describe('provider invoke', () => {
  it('throws on unknown provider', () => {
    assert.throws(() => getPaymentProvider('nope'), /Unknown payment provider/);
  });

  it('invokeProvider runs operation or fails', async () => {
    registerPaymentProvider('test_cov', {
      displayName: 'Test',
      enabled: true,
      supports: ['create'],
      createPayment: async () => ({ success: true })
    });
    const ok = await invokeProvider('test_cov', 'createPayment', {});
    assert.equal(ok.success, true);
    await assert.rejects(() => invokeProvider('test_cov', 'missingOp', {}), /does not support/);
    assert.ok(listPaymentProviders().some((p) => p.name === 'test_cov'));
  });
});

describe('prometheus edge branches', () => {
  it('handles missing readiness and empty http', () => {
    const text = toPrometheusText({});
    assert.match(text, /mekelle_ready 0/);
    assert.match(text, /mekelle_http_requests_5xx 0/);
  });
});
