export const paypalProvider = {
  name: 'paypal',
  displayName: 'PayPal',
  supports: ['create', 'authorize', 'capture', 'cancel', 'refund', 'verify', 'webhook'],
  enabled: false,

  async createPayment({ payment, returnUrl }) {
    return {
      success: true,
      status: 'pending',
      providerReference: `paypal-${payment.id}`,
      checkoutUrl: returnUrl ? `${returnUrl}?paymentId=${payment.id}&provider=paypal` : null,
      metadata: { mode: 'future_ready', note: 'Register PAYPAL_CLIENT_ID to enable' }
    };
  },

  async authorizePayment(ctx) { return { success: true, status: 'authorized', providerReference: ctx.payment.provider_reference }; },
  async capturePayment(ctx) { return { success: true, status: 'captured', capturedAmountEtb: ctx.payment.amount_etb }; },
  async cancelPayment() { return { success: true, status: 'cancelled' }; },
  async refundPayment({ amountEtb }) { return { success: true, status: 'refunded', amountEtb }; },
  async verifyPayment({ payment }) { return { success: true, status: payment.status, providerReference: payment.provider_reference }; },
  async verifyWebhook() { return { signatureValid: false, eventType: 'not_implemented', status: 'pending' }; }
};
