import crypto from 'node:crypto';

function getConfig() {
  const sandbox = process.env.CBE_BIRR_SANDBOX !== 'false';
  return {
    sandbox,
    baseUrl: sandbox
      ? (process.env.CBE_BIRR_SANDBOX_URL || 'https://sandbox.cbebirr.com/api')
      : (process.env.CBE_BIRR_PRODUCTION_URL || 'https://api.cbebirr.com'),
    merchantCode: process.env.CBE_BIRR_MERCHANT_CODE,
    apiKey: process.env.CBE_BIRR_API_KEY,
    webhookSecret: process.env.CBE_BIRR_WEBHOOK_SECRET,
    callbackUrl: process.env.CBE_BIRR_CALLBACK_URL || `${process.env.API_PUBLIC_URL || 'http://localhost:4000'}/api/webhooks/cbe-birr`
  };
}

export function verifyCbeBirrSignature(payload, signature, secret) {
  const computed = crypto
    .createHmac('sha512', secret || getConfig().webhookSecret || '')
    .update(typeof payload === 'string' ? payload : JSON.stringify(payload))
    .digest('hex');
  if (!signature || !secret) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(signature));
  } catch {
    return false;
  }
}

export const cbeBirrProvider = {
  name: 'cbe_birr',
  displayName: 'CBE Birr',
  supports: ['create', 'authorize', 'capture', 'cancel', 'verify', 'refund', 'webhook'],
  enabled: true,

  async createPayment({ payment, customer, returnUrl }) {
    const config = getConfig();
    const reference = `cbe-${payment.id}`;

    if (!config.merchantCode && config.sandbox) {
      return {
        success: true,
        status: 'pending',
        providerReference: reference,
        checkoutUrl: `${returnUrl || ''}?paymentId=${payment.id}&provider=cbe_birr&sandbox=1`,
        metadata: { sandbox: true, mode: 'stub' }
      };
    }

    const start = Date.now();
    const response = await fetch(`${config.baseUrl}/v1/payments/initiate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`
      },
      body: JSON.stringify({
        merchantCode: config.merchantCode,
        reference,
        amount: payment.amount_etb,
        currency: 'ETB',
        customerPhone: customer?.phone,
        callbackUrl: config.callbackUrl,
        returnUrl
      })
    }).catch((err) => ({ ok: false, error: err.message }));

    if (!response.ok) {
      return { success: false, error: response.error || 'CBE Birr initiation failed', latencyMs: Date.now() - start };
    }

    const data = await response.json().catch(() => ({}));
    return {
      success: true,
      status: 'pending',
      providerReference: reference,
      providerTransactionId: data.transactionId,
      checkoutUrl: data.paymentUrl,
      latencyMs: Date.now() - start,
      metadata: data
    };
  },

  async authorizePayment({ payment }) {
    return {
      success: true,
      status: 'authorized',
      providerReference: payment.provider_reference,
      providerTransactionId: payment.provider_transaction_id
    };
  },

  async capturePayment({ payment }) {
    return {
      success: true,
      status: 'captured',
      capturedAmountEtb: payment.amount_etb,
      providerReference: payment.provider_reference
    };
  },

  async cancelPayment({ payment }) {
    return { success: true, status: 'cancelled', providerReference: payment.provider_reference };
  },

  async refundPayment({ payment, amountEtb }) {
    return { success: true, status: 'refunded', refundId: `cbe-ref-${payment.id}`, amountEtb };
  },

  async verifyPayment({ payment, providerReference }) {
    const config = getConfig();
    const ref = providerReference || payment.provider_reference;
    if (!config.merchantCode) {
      return { success: true, status: 'captured', providerReference: ref };
    }
    const response = await fetch(`${config.baseUrl}/v1/payments/${ref}/status`, {
      headers: { Authorization: `Bearer ${config.apiKey}` }
    });
    const data = await response.json().catch(() => ({}));
    const paid = data.status === 'COMPLETED' || data.status === 'SUCCESS';
    return {
      success: paid,
      status: paid ? 'captured' : 'pending',
      providerReference: ref,
      providerTransactionId: data.transactionId
    };
  },

  async verifyWebhook({ payload, signature, rawBody }) {
    const config = getConfig();
    let valid;
    const allowUnsigned = process.env.NODE_ENV !== 'production'
      && config.sandbox
      && !config.webhookSecret
      && !signature;
    if (allowUnsigned) {
      valid = true;
    } else {
      valid = verifyCbeBirrSignature(rawBody || payload, signature, config.webhookSecret);
    }
    const paid = payload?.status === 'COMPLETED' || payload?.status === 'SUCCESS';
    return {
      signatureValid: valid,
      eventType: paid ? 'payment.captured' : 'payment.updated',
      providerReference: payload?.reference || payload?.merchantReference,
      providerTransactionId: payload?.transactionId,
      status: paid ? 'captured' : 'authorized',
      idempotencyKey: payload?.transactionId || payload?.reference
    };
  }
};
