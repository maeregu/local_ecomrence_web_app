import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../lib/apiClient.js', () => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  del: vi.fn()
}));

describe('paymentService (web)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('lists providers via apiClient', async () => {
    const { get } = await import('../lib/apiClient.js');
    get.mockResolvedValueOnce({ data: [{ name: 'cash_on_delivery' }] });
    const { getPaymentProviders } = await import('../services/paymentService.js');
    const data = await getPaymentProviders();
    expect(data[0].name).toBe('cash_on_delivery');
    expect(get).toHaveBeenCalledWith('/api/payments/providers');
  });

  it('creates payment with idempotency header', async () => {
    const { post } = await import('../lib/apiClient.js');
    post.mockResolvedValueOnce({ data: { payment: { id: 'p1' } } });
    const { createPayment } = await import('../services/paymentService.js');
    await createPayment({ parentOrderId: 'o1', paymentMethod: 'cash_on_delivery', amountEtb: 10 }, 'idem-1');
    expect(post).toHaveBeenCalledWith(
      '/api/payments',
      expect.any(Object),
      expect.objectContaining({ headers: { 'Idempotency-Key': 'idem-1' } })
    );
  });
});
