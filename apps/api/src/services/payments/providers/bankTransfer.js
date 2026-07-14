export const bankTransferProvider = {
  name: 'bank_transfer',
  displayName: 'Bank Transfer',
  supports: ['create', 'verify', 'capture', 'cancel'],
  enabled: false,

  async createPayment({ payment }) {
    const reference = `bt-${payment.id}`;
    return {
      success: true,
      status: 'pending',
      providerReference: reference,
      metadata: {
        mode: 'future_ready',
        bankName: process.env.BANK_TRANSFER_BANK_NAME || 'Commercial Bank of Ethiopia',
        accountNumber: process.env.BANK_TRANSFER_ACCOUNT ? '****' + process.env.BANK_TRANSFER_ACCOUNT.slice(-4) : null,
        reference
      }
    };
  },

  async capturePayment({ payment }) {
    return { success: true, status: 'captured', capturedAmountEtb: payment.amount_etb };
  },

  async cancelPayment() { return { success: true, status: 'cancelled' }; },
  async verifyPayment({ payment }) { return { success: true, status: payment.status, providerReference: payment.provider_reference }; }
};
