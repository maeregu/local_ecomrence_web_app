import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { stripeProvider } from '../../src/services/payments/providers/stripe.js';
import { paypalProvider } from '../../src/services/payments/providers/paypal.js';
import { bankTransferProvider } from '../../src/services/payments/providers/bankTransfer.js';
import { registerPaymentProvider, getPaymentProvider } from '../../src/services/payments/providers/index.js';

describe('future-ready payment providers', () => {
  const payment = { id: 'pay-1', amount_etb: 100, provider_reference: 'ref-1', parent_order_id: 'o1' };

  it('stripe stub creates pending payment', async () => {
    const result = await stripeProvider.createPayment({ payment, returnUrl: 'http://x' });
    assert.equal(result.success, true);
    assert.equal(result.status, 'pending');
    assert.ok((await stripeProvider.capturePayment({ payment })).success);
    assert.ok((await stripeProvider.cancelPayment({ payment })).success);
    assert.ok((await stripeProvider.refundPayment({ amountEtb: 10 })).success);
    assert.ok((await stripeProvider.verifyPayment({ payment })).success);
    assert.equal((await stripeProvider.verifyWebhook()).signatureValid, false);
  });

  it('paypal stub supports lifecycle', async () => {
    assert.ok((await paypalProvider.createPayment({ payment, returnUrl: 'http://x' })).success);
    assert.ok((await paypalProvider.authorizePayment({ payment })).success);
    assert.ok((await paypalProvider.capturePayment({ payment })).success);
    assert.ok((await paypalProvider.cancelPayment()).success);
    assert.ok((await paypalProvider.refundPayment({ amountEtb: 5 })).success);
    assert.ok((await paypalProvider.verifyPayment({ payment })).success);
  });

  it('bank transfer returns reference metadata', async () => {
    const created = await bankTransferProvider.createPayment({ payment });
    assert.equal(created.success, true);
    assert.ok(created.providerReference.startsWith('bt-'));
    assert.ok((await bankTransferProvider.capturePayment({ payment })).success);
    assert.ok((await bankTransferProvider.cancelPayment()).success);
    assert.ok((await bankTransferProvider.verifyPayment({ payment })).success);
  });

  it('registerPaymentProvider swaps adapters', () => {
    registerPaymentProvider('stripe', { ...stripeProvider, enabled: true, displayName: 'Stripe Live' });
    assert.equal(getPaymentProvider('stripe').displayName, 'Stripe Live');
  });
});

describe('prometheus exposition', () => {
  it('emits mekelle_* series', async () => {
    const { toPrometheusText } = await import('../../src/utils/prometheus.js');
    const text = toPrometheusText({
      readiness: { ready: true, checks: { database: { status: 'up', latencyMs: 3 } } },
      http: { latency: { p95: 120 }, requestsByStatus: { 200: 10, 500: 1 } },
      snapshot: { paymentQueueDepth: 2, memory: { heapUsed: 1000 } }
    });
    assert.match(text, /mekelle_ready 1/);
    assert.match(text, /mekelle_payment_queue_depth 2/);
    assert.match(text, /mekelle_http_requests_5xx 1/);
  });
});
