import { query } from '../../../db/index.js';

export const cashOnDeliveryProvider = {
  name: 'cash_on_delivery',
  displayName: 'Cash on Delivery',
  supports: ['create', 'capture', 'cancel', 'verify'],
  enabled: true,

  async createPayment({ payment, order, customer }) {
    const config = await getCodConfig();
    const eligibility = await checkCodEligibility({ payment, order, customer, config });
    if (!eligibility.eligible) {
      return { success: false, error: eligibility.reason, status: 'failed' };
    }
    return {
      success: true,
      status: 'pending',
      providerReference: `cod-${payment.id}`,
      metadata: { collectOnDelivery: true, maxAmountEtb: config.maxAmountEtb }
    };
  },

  async capturePayment({ payment }) {
    return {
      success: true,
      status: 'captured',
      capturedAmountEtb: payment.amount_etb,
      providerReference: payment.provider_reference || `cod-${payment.id}`
    };
  },

  async cancelPayment({ payment }) {
    return { success: true, status: 'cancelled', providerReference: payment.provider_reference };
  },

  async verifyPayment({ payment }) {
    return {
      success: true,
      status: payment.status,
      providerReference: payment.provider_reference
    };
  }
};

async function getCodConfig() {
  const { rows } = await query(
    "SELECT config FROM payment_provider_config WHERE provider = 'cash_on_delivery'"
  );
  const config = rows[0]?.config || {};
  return {
    maxAmountEtb: Number(config.maxAmountEtb) || 50000,
    restrictedRegions: config.restrictedRegions || [],
    restrictedVendorIds: config.restrictedVendorIds || []
  };
}

async function checkCodEligibility({ payment, order, config }) {
  if (Number(payment.amount_etb) > config.maxAmountEtb) {
    return { eligible: false, reason: `COD maximum amount is ${config.maxAmountEtb} ETB` };
  }
  if (order?.delivery_zone && config.restrictedRegions.some((r) => r.toLowerCase() === order.delivery_zone.toLowerCase())) {
    return { eligible: false, reason: 'COD is not available in this delivery zone' };
  }
  if (config.restrictedVendorIds?.length) {
    const vendors = await query(
      'SELECT vendor_id FROM orders WHERE parent_order_id = $1',
      [payment.parent_order_id]
    );
    const blocked = vendors.rows.some((v) => config.restrictedVendorIds.includes(v.vendor_id));
    if (blocked) return { eligible: false, reason: 'COD is not available for one or more vendors in this order' };
  }
  return { eligible: true };
}
