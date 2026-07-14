import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canTransition,
  assertTransition,
  isTerminalStatus,
  isRefundable,
  PaymentStatus
} from '../../src/services/payments/paymentStateMachine.js';
import { calculateSettlement } from '../../src/services/settlementService.js';
import { HttpError, AppError, ErrorCode, toErrorResponse, isRetryableError } from '../../src/utils/errors.js';
import { hasPermission, PERMISSION_MATRIX } from '../../src/services/adminPortalService.js';
import { canCapturePayment } from '../../src/middleware/rbac.js';
import { getInMemoryMetrics, metricsMiddleware } from '../../src/middleware/metrics.js';
import { createRequestId, logger } from '../../src/utils/logger.js';
import { listPaymentProviders, getPaymentProvider } from '../../src/services/payments/providers/index.js';

describe('paymentStateMachine', () => {
  it('allows pending to captured', () => {
    assert.equal(canTransition('pending', 'captured'), true);
  });
  it('blocks captured to pending', () => {
    assert.equal(canTransition('captured', 'pending'), false);
  });
  it('assertTransition throws on illegal path', () => {
    assert.throws(() => assertTransition('failed', 'captured'));
  });
  it('identifies terminal and refundable states', () => {
    assert.equal(isTerminalStatus('refunded'), true);
    assert.equal(isRefundable(PaymentStatus.CAPTURED), true);
    assert.equal(isRefundable(PaymentStatus.PENDING), false);
  });
  it('allows partial refund loops', () => {
    assert.equal(canTransition('partially_refunded', 'partially_refunded'), true);
    assert.equal(canTransition('partially_refunded', 'refunded'), true);
  });
});

describe('settlement calculations', () => {
  it('splits 2.5% commission', () => {
    const calc = calculateSettlement({ grossAmountEtb: 1000, commissionRate: 2.5 });
    assert.equal(calc.commissionEtb, 25);
    assert.equal(calc.vendorEarningsEtb, 975);
    assert.equal(calc.platformEarningsEtb, 25);
  });
  it('handles zero commission', () => {
    const calc = calculateSettlement({ grossAmountEtb: 500, commissionRate: 0 });
    assert.equal(calc.vendorEarningsEtb, 500);
  });
});

describe('error taxonomy', () => {
  it('maps HttpError statuses to codes', () => {
    assert.equal(new HttpError(401, 'x').code, ErrorCode.UNAUTHORIZED);
    assert.equal(new HttpError(403, 'x').code, ErrorCode.FORBIDDEN);
    assert.equal(new HttpError(422, 'x').code, ErrorCode.VALIDATION);
  });
  it('hides internals on 500', () => {
    const { status, body } = toErrorResponse(new Error('secret stack'));
    assert.equal(status, 500);
    assert.equal(body.error, 'Something went wrong');
    assert.equal(body.retryable, false);
  });
  it('exposes AppError business messages', () => {
    const { body } = toErrorResponse(new AppError(422, 'Out of stock', { code: ErrorCode.BUSINESS }));
    assert.equal(body.error, 'Out of stock');
    assert.equal(body.code, ErrorCode.BUSINESS);
  });
  it('detects retryable network codes', () => {
    assert.equal(isRetryableError({ code: 'ETIMEDOUT' }), true);
    assert.equal(isRetryableError({ retryable: true }), true);
  });
});

describe('admin permissions', () => {
  it('super_admin has wildcard', () => {
    assert.equal(hasPermission('super_admin', 'payments'), true);
  });
  it('finance can access payments not users', () => {
    assert.equal(hasPermission('finance', 'payments'), true);
    assert.equal(hasPermission('finance', 'users'), false);
  });
  it('support cannot access payments', () => {
    assert.equal(hasPermission('support', 'payments'), false);
  });
  it('permission matrix covers all admin roles', () => {
    for (const role of Object.keys(PERMISSION_MATRIX)) {
      assert.ok(Array.isArray(PERMISSION_MATRIX[role]));
    }
  });
});

describe('capture RBAC', () => {
  const paymentCod = { payment_method: 'cash_on_delivery', customer_id: 'c1' };
  const paymentDigital = { payment_method: 'telebirr', customer_id: 'c1' };

  it('customer can capture own COD', () => {
    assert.equal(canCapturePayment({ id: 'c1', role: 'customer' }, paymentCod), true);
  });
  it('customer cannot capture digital', () => {
    assert.equal(canCapturePayment({ id: 'c1', role: 'customer' }, paymentDigital), false);
  });
  it('admin can capture any', () => {
    assert.equal(canCapturePayment({ id: 'a1', role: 'admin' }, paymentDigital), true);
  });
  it('rejects null actors', () => {
    assert.equal(canCapturePayment(null, paymentCod), false);
  });
});

describe('providers registry', () => {
  it('lists core adapters', () => {
    const names = listPaymentProviders().map((p) => p.name);
    assert.ok(names.includes('cash_on_delivery'));
    assert.ok(names.includes('telebirr'));
    assert.ok(names.includes('chapa'));
  });
  it('resolves COD provider', () => {
    const p = getPaymentProvider('cash_on_delivery');
    assert.equal(p.name, 'cash_on_delivery');
    assert.ok(typeof p.createPayment === 'function');
  });
});

describe('logger & metrics', () => {
  it('creates request ids', () => {
    assert.match(createRequestId(), /^[0-9a-f-]{36}$/i);
  });
  it('logger methods exist', () => {
    assert.equal(typeof logger.info, 'function');
    assert.equal(typeof logger.error, 'function');
  });
  it('metrics middleware increments counters', () => {
    const req = {};
    const listeners = {};
    const res = { on: (ev, fn) => { listeners[ev] = fn; }, statusCode: 200 };
    metricsMiddleware(req, res, () => {});
    listeners.finish();
    const m = getInMemoryMetrics();
    assert.ok(m.requestsTotal >= 1);
    assert.ok(m.latency.count >= 1);
  });
});
