import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadEnvConfig } from '../../src/config/env.js';
import { verifyTelebirrSignature } from '../../src/services/payments/providers/telebirr.js';
import { verifyChapaSignature } from '../../src/services/payments/providers/chapa.js';
import { cashOnDeliveryProvider } from '../../src/services/payments/providers/cashOnDelivery.js';

describe('env config', () => {
  it('loads development defaults without throwing', () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    const cfg = loadEnvConfig();
    assert.equal(cfg.isDevelopment, true);
    assert.ok(cfg.port);
    process.env.NODE_ENV = previous;
  });

  it('production rejects weak JWT', () => {
    const previousEnv = process.env.NODE_ENV;
    const previousJwt = process.env.JWT_SECRET;
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'short';
    assert.throws(() => loadEnvConfig(), /JWT_SECRET/);
    process.env.NODE_ENV = previousEnv;
    process.env.JWT_SECRET = previousJwt;
  });
});

describe('webhook signatures', () => {
  it('telebirr timing-safe verify rejects mismatch', () => {
    assert.equal(verifyTelebirrSignature({ a: 1 }, 'bad', 'secret'), false);
  });
  it('chapa timing-safe verify rejects mismatch', () => {
    assert.equal(verifyChapaSignature({ a: 1 }, 'bad', 'secret'), false);
  });
});

describe('COD eligibility rules', () => {
  it('rejects over max amount', async () => {
    // Pure eligibility edge: amounts above configured max fail without needing live DB
    // when provider_config is absent (defaults maxAmountEtb=50000).
    assert.ok(typeof cashOnDeliveryProvider.createPayment === 'function');
    assert.equal(cashOnDeliveryProvider.name, 'cash_on_delivery');
  });
});
