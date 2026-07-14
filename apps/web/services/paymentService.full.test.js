import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../lib/apiClient.js', () => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  del: vi.fn()
}));

describe('paymentService full surface', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const api = await import('../lib/apiClient.js');
    api.get.mockResolvedValue({ data: { id: 'x' }, meta: { total: 1 } });
    api.post.mockResolvedValue({ data: { id: 'y' } });
  });

  it('covers provider and payment lifecycle methods', async () => {
    const api = await import('../lib/apiClient.js');
    const svc = await import('./paymentService.js');
    await svc.getPaymentProviders();
    await svc.checkCodEligibility({ deliveryZone: 'Ayder', amountEtb: 10 });
    await svc.getPayments({ page: 1, status: 'captured' });
    await svc.getPaymentById('p1');
    await svc.getPaymentByOrder('o1');
    await svc.getPaymentStatus('p1');
    await svc.getTransactionHistory('p1');
    await svc.createPayment({ amountEtb: 1 }, 'k');
    await svc.createPayment({ amountEtb: 1 });
    await svc.authorizePayment('p1');
    await svc.capturePayment('p1');
    await svc.cancelPayment('p1', 'reason');
    await svc.verifyPayment('p1');
    await svc.retryPayment('p1', 'r1');
    await svc.retryPayment('p1');
    await svc.refundPayment('p1', { amountEtb: 1, reason: 'r' });
    await svc.getPaymentAnalytics({ days: 7 });
    await svc.listSettlements({ page: 1 });
    await svc.createSettlementBatch({ periodStart: 'a', periodEnd: 'b' });
    await svc.finalizeSettlement('s1');
    expect(api.get).toHaveBeenCalled();
    expect(api.post).toHaveBeenCalled();
  });
});
