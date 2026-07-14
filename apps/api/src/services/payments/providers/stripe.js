export const stripeProvider = {
  name: 'stripe',
  displayName: 'Stripe',
  supports: ['create', 'authorize', 'capture', 'cancel', 'refund', 'verify', 'webhook'],
  enabled: false,

  async createPayment({ payment, returnUrl }) {
    return {
      success: true,
      status: 'pending',
      providerReference: `stripe-${payment.id}`,
      checkoutUrl: returnUrl ? `${returnUrl}?paymentId=${payment.id}&provider=stripe` : null,
      metadata: { mode: 'future_ready', note: 'Register STRIPE_SECRET_KEY to enable' }
    };
  },

  async authorizePayment(ctx) { return { success: true, status: 'authorized', providerReference: ctx.payment.provider_reference }; },
  async capturePayment(ctx) { return { success: true, status: 'captured', capturedAmountEtb: ctx.payment.amount_etb }; },
  async cancelPayment(ctx) { return { success: true, status: 'cancelled' }; },
  async refundPayment({ amountEtb }) { return { success: true, status: 'refunded', amountEtb }; },
  async verifyPayment({ payment }) { return { success: true, status: payment.status, providerReference: payment.provider_reference }; },
  async verifyWebhook() { return { signatureValid: false, eventType: 'not_implemented', status: 'pending' }; }
};
