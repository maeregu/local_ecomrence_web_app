import crypto from 'node:crypto';

function getConfig() {
  const sandbox = process.env.CHAPA_SANDBOX !== 'false';
  return {
    sandbox,
    baseUrl: sandbox
      ? 'https://api.chapa.co/v1'
      : 'https://api.chapa.co/v1',
    secretKey: process.env.CHAPA_SECRET_KEY,
    publicKey: process.env.CHAPA_PUBLIC_KEY,
    webhookSecret: process.env.CHAPA_WEBHOOK_SECRET || process.env.CHAPA_SECRET_KEY,
    callbackUrl: process.env.CHAPA_CALLBACK_URL || `${process.env.API_PUBLIC_URL || 'http://localhost:4000'}/api/webhooks/chapa`
  };
}

export function verifyChapaSignature(payload, signature, secret) {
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

export const chapaProvider = {
  name: 'chapa',
  displayName: 'Chapa',
  supports: ['create', 'authorize', 'capture', 'cancel', 'verify', 'refund', 'webhook'],
  enabled: true,

  async createPayment({ payment, customer, returnUrl }) {
    const config = getConfig();
    const reference = `chapa-${payment.id}`;

    if (!config.secretKey) {
      return {
        success: true,
        status: 'pending',
        providerReference: reference,
        checkoutUrl: `${returnUrl || ''}?paymentId=${payment.id}&provider=chapa&sandbox=1`,
        metadata: { sandbox: true, mode: 'stub' }
      };
    }

    const start = Date.now();
    const response = await fetch(`${config.baseUrl}/transaction/initialize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.secretKey}`
      },
      body: JSON.stringify({
        amount: String(payment.amount_etb),
        currency: 'ETB',
        email: customer?.email,
        first_name: customer?.name?.split(' ')[0] || 'Customer',
        last_name: customer?.name?.split(' ').slice(1).join(' ') || 'User',
        phone_number: customer?.phone,
        tx_ref: reference,
        callback_url: config.callbackUrl,
        return_url: returnUrl,
        customization: { title: 'Mekelle Market', description: `Payment for order` },
        meta: { payment_id: payment.id, parent_order_id: payment.parent_order_id }
      })
    }).catch((err) => ({ ok: false, error: err.message }));

    if (!response.ok) {
      const err = await response.json?.().catch(() => ({}));
      return { success: false, error: err.message || 'Chapa initialization failed', latencyMs: Date.now() - start };
    }

    const data = await response.json();
    return {
      success: true,
      status: 'pending',
      providerReference: reference,
      checkoutUrl: data.data?.checkout_url,
      latencyMs: Date.now() - start,
      metadata: data.data || data
    };
  },

  async authorizePayment({ payment }) {
    return {
      success: true,
      status: 'authorized',
      providerReference: payment.provider_reference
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
    if (!config.secretKey) {
      return { success: true, status: 'refunded', refundId: `chapa-ref-${Date.now()}`, amountEtb, reason };
    }
    const response = await fetch(`${config.baseUrl}/transaction/refund`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.secretKey}`
      },
      body: JSON.stringify({
        tx_ref: payment.provider_reference,
        amount: amountEtb,
        reason
      })
    });
    const data = await response.json().catch(() => ({}));
    return {
      success: response.ok,
      status: 'refunded',
      refundId: data.data?.id || `chapa-ref-${payment.id}`,
      amountEtb
    };
  },

  async verifyPayment({ payment, providerReference }) {
    const config = getConfig();
    const ref = providerReference || payment.provider_reference;
    if (!config.secretKey) {
      return { success: true, status: 'captured', providerReference: ref };
    }
    const response = await fetch(`${config.baseUrl}/transaction/verify/${ref}`, {
      headers: { Authorization: `Bearer ${config.secretKey}` }
    });
    const data = await response.json().catch(() => ({}));
    const paid = data.status === 'success' && data.data?.status === 'success';
    return {
      success: paid,
      status: paid ? 'captured' : 'pending',
      providerReference: ref,
      providerTransactionId: data.data?.id,
      metadata: data.data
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
      valid = verifyChapaSignature(rawBody || payload, signature, config.webhookSecret);
    }
    const paid = payload?.status === 'success' || payload?.event === 'charge.success';
    return {
      signatureValid: valid,
      eventType: paid ? 'payment.captured' : 'payment.updated',
      providerReference: payload?.tx_ref || payload?.reference,
      providerTransactionId: payload?.id || payload?.transaction_id,
      status: paid ? 'captured' : 'authorized',
      idempotencyKey: payload?.id || payload?.tx_ref,
      metadata: payload
    };
  }
};
