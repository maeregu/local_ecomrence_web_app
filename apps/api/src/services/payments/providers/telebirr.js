import crypto from 'node:crypto';

function getConfig() {
  const sandbox = process.env.TELEBIRR_SANDBOX !== 'false';
  return {
    sandbox,
    baseUrl: sandbox
      ? (process.env.TELEBIRR_SANDBOX_URL || 'https://sandbox.telebirr.et/api')
      : (process.env.TELEBIRR_PRODUCTION_URL || 'https://api.telebirr.et'),
    appId: process.env.TELEBIRR_APP_ID,
    appKey: process.env.TELEBIRR_APP_KEY,
    merchantId: process.env.TELEBIRR_MERCHANT_ID,
    publicKey: process.env.TELEBIRR_PUBLIC_KEY,
    webhookSecret: process.env.TELEBIRR_WEBHOOK_SECRET,
    callbackUrl: process.env.TELEBIRR_CALLBACK_URL || `${process.env.API_PUBLIC_URL || 'http://localhost:4000'}/api/webhooks/telebirr`
  };
}

export function verifyTelebirrSignature(payload, signature, secret) {
  const computed = crypto
    .createHmac('sha256', secret || getConfig().webhookSecret || '')
    .update(typeof payload === 'string' ? payload : JSON.stringify(payload))
    .digest('hex');
  if (!signature || !secret) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(signature));
  } catch {
    return false;
  }
}

export const telebirrProvider = {
  name: 'telebirr',
  displayName: 'Telebirr',
  supports: ['create', 'authorize', 'capture', 'cancel', 'verify', 'refund', 'webhook'],
  enabled: true,

  async createPayment({ payment, customer, returnUrl }) {
    const config = getConfig();
    const reference = `tb-${payment.id}`;
    const checkoutUrl = config.sandbox && !config.appId
      ? `${returnUrl || '/orders/confirmation'}?paymentId=${payment.id}&provider=telebirr&sandbox=1`
      : null;

    if (!config.appId && config.sandbox) {
      return {
        success: true,
        status: 'pending',
        providerReference: reference,
        checkoutUrl,
        metadata: { sandbox: true, mode: 'stub' }
      };
    }

    const start = Date.now();
    const response = await fetch(`${config.baseUrl}/payment/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-APP-KEY': config.appKey },
      body: JSON.stringify({
        appId: config.appId,
        merchantId: config.merchantId,
        outTradeNo: reference,
        totalAmount: String(payment.amount_etb),
        subject: `Order ${payment.parent_order_id}`,
        notifyUrl: config.callbackUrl,
        returnUrl: returnUrl || config.callbackUrl,
        customerPhone: customer?.phone
      })
    }).catch((err) => ({ ok: false, error: err.message }));

    if (!response.ok) {
      return { success: false, error: response.error || 'Telebirr initiation failed', latencyMs: Date.now() - start };
    }

    const data = await response.json().catch(() => ({}));
    return {
      success: true,
      status: 'pending',
      providerReference: reference,
      providerTransactionId: data.tradeNo || data.transactionId,
      checkoutUrl: data.checkoutUrl || data.payUrl,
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

  async refundPayment({ payment, amountEtb, reason }) {
    const config = getConfig();
    if (!config.appId) {
      return { success: true, status: 'refunded', refundId: `tb-ref-${Date.now()}`, amountEtb, reason };
    }
    return { success: true, status: 'refunded', refundId: `tb-ref-${payment.id}`, amountEtb };
  },

  async verifyPayment({ payment, providerReference }) {
    const config = getConfig();
    const ref = providerReference || payment.provider_reference;
    if (!config.appId) {
      return { success: true, status: 'captured', providerReference: ref };
    }
    const response = await fetch(`${config.baseUrl}/payment/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-APP-KEY': config.appKey },
      body: JSON.stringify({ outTradeNo: ref })
    });
    const data = await response.json().catch(() => ({}));
    const paid = data.tradeStatus === 'SUCCESS' || data.status === 'paid';
    return {
      success: paid,
      status: paid ? 'captured' : 'pending',
      providerReference: ref,
      providerTransactionId: data.tradeNo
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
      valid = verifyTelebirrSignature(rawBody || payload, signature, config.webhookSecret);
    }
    const paid = payload?.tradeStatus === 'SUCCESS' || payload?.status === 'paid';
    return {
      signatureValid: valid,
      eventType: paid ? 'payment.captured' : 'payment.updated',
      providerReference: payload?.outTradeNo || payload?.reference,
      providerTransactionId: payload?.tradeNo,
      status: paid ? 'captured' : 'authorized',
      idempotencyKey: payload?.tradeNo || payload?.outTradeNo
    };
  }
};
