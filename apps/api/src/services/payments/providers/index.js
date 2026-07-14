import { cashOnDeliveryProvider } from './cashOnDelivery.js';
import { telebirrProvider } from './telebirr.js';
import { cbeBirrProvider } from './cbeBirr.js';
import { chapaProvider } from './chapa.js';
import { stripeProvider } from './stripe.js';
import { paypalProvider } from './paypal.js';
import { bankTransferProvider } from './bankTransfer.js';

const PROVIDERS = {
  cash_on_delivery: cashOnDeliveryProvider,
  telebirr: telebirrProvider,
  cbe_birr: cbeBirrProvider,
  chapa: chapaProvider,
  stripe: stripeProvider,
  paypal: paypalProvider,
  bank_transfer: bankTransferProvider
};

export function getPaymentProvider(methodOrProvider) {
  const provider = PROVIDERS[methodOrProvider];
  if (!provider) throw new Error(`Unknown payment provider: ${methodOrProvider}`);
  return provider;
}

export function registerPaymentProvider(name, adapter) {
  PROVIDERS[name] = adapter;
}

export function listPaymentProviders() {
  return Object.entries(PROVIDERS).map(([name, adapter]) => ({
    name,
    displayName: adapter.displayName || name,
    enabled: adapter.enabled !== false,
    supports: adapter.supports || []
  }));
}

export async function invokeProvider(method, operation, ctx) {
  const provider = getPaymentProvider(method);
  const fn = provider[operation];
  if (!fn) throw new Error(`Provider ${method} does not support ${operation}`);
  return fn(ctx);
}
