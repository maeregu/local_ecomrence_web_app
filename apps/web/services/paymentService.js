import { get, post } from '../lib/apiClient.js';

export async function getPaymentProviders() {
  const { data } = await get('/api/payments/providers');
  return data;
}

export async function checkCodEligibility({ deliveryZone, amountEtb, parentOrderId }) {
  const { data } = await get('/api/payments/cod/eligibility', {
    query: { deliveryZone, amountEtb, parentOrderId }
  });
  return data;
}

export async function getPayments({ page = 1, limit = 20, status, provider } = {}) {
  const { data, meta } = await get('/api/payments', { query: { page, limit, status, provider } });
  return { items: data, meta };
}

export async function getPaymentById(id) {
  const { data } = await get(`/api/payments/${id}`);
  return data;
}

export async function getPaymentByOrder(parentOrderId) {
  const { data } = await get(`/api/payments/order/${parentOrderId}`);
  return data;
}

export async function getPaymentStatus(id) {
  const { data } = await get(`/api/payments/${id}/status`);
  return data;
}

export async function getTransactionHistory(id) {
  const { data } = await get(`/api/payments/${id}/transactions`);
  return data;
}

export async function createPayment(payload, idempotencyKey) {
  const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {};
  const { data } = await post('/api/payments', payload, { headers });
  return data;
}

export async function authorizePayment(id) {
  const { data } = await post(`/api/payments/${id}/authorize`);
  return data;
}

export async function capturePayment(id) {
  const { data } = await post(`/api/payments/${id}/capture`);
  return data;
}

export async function cancelPayment(id, reason) {
  const { data } = await post(`/api/payments/${id}/cancel`, { reason });
  return data;
}

export async function verifyPayment(id) {
  const { data } = await post(`/api/payments/${id}/verify`);
  return data;
}

export async function retryPayment(id, idempotencyKey) {
  const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {};
  const { data } = await post(`/api/payments/${id}/retry`, {}, { headers });
  return data;
}

export async function refundPayment(id, { amountEtb, reason, requiresApproval }) {
  const { data } = await post(`/api/payments/${id}/refund`, { amountEtb, reason, requiresApproval });
  return data;
}

export async function getPaymentAnalytics({ days = 30, provider } = {}) {
  const { data } = await get('/api/payments/analytics', { query: { days, provider } });
  return data;
}

export async function listSettlements({ page = 1, limit = 20, status } = {}) {
  const { data, meta } = await get('/api/payments/settlements', { query: { page, limit, status } });
  return { items: data, meta };
}

export async function createSettlementBatch({ periodStart, periodEnd }) {
  const { data } = await post('/api/payments/settlements', { periodStart, periodEnd });
  return data;
}

export async function finalizeSettlement(id) {
  const { data } = await post(`/api/payments/settlements/${id}/finalize`);
  return data;
}
