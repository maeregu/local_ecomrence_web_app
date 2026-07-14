import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../lib/apiClient.js', () => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  del: vi.fn()
}));

vi.mock('../lib/token.js', () => ({
  saveToken: vi.fn(),
  removeToken: vi.fn(),
  getToken: vi.fn()
}));

describe('auth and cart and order coverage', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const api = await import('../lib/apiClient.js');
    api.get.mockResolvedValue({ data: { id: '1', role: 'customer', items: [{ id: 'i1', product_id: 'p1', quantity: 1, price_etb: 10 }], subtotalEtb: 10 }, meta: {} });
    api.post.mockResolvedValue({ data: { token: 't', id: 'o1', items: [], subtotalEtb: 0 } });
    api.patch.mockResolvedValue({ data: { id: '1', name: 'A' } });
    api.del.mockResolvedValue({ data: {} });
  });

  it('authService register verify update logout', async () => {
    const token = await import('../lib/token.js');
    const auth = await import('./authService.js');
    await auth.register({ email: 'a@b.com' });
    expect(token.saveToken).toHaveBeenCalled();
    await auth.verify2FA({ challengeId: 'c', code: '1' });
    await auth.updateProfile({ name: 'A' });
    await auth.refreshProfile();
    auth.logoutLocal();
    expect(token.removeToken).toHaveBeenCalled();
    await auth.logout();
    const api = await import('../lib/apiClient.js');
    api.post.mockRejectedValueOnce(new Error('offline'));
    await auth.logout();
  });

  it('cartService mutations and merge', async () => {
    const cart = await import('./cartService.js');
    await cart.addItem('p1', 2);
    await cart.updateItem('i1', 3);
    await cart.removeItem('i1');
    await cart.clearCart();
    const api = await import('../lib/apiClient.js');
    api.get.mockResolvedValueOnce({ data: { items: [], subtotalEtb: 0 } });
    await cart.clearCart();
    api.get.mockResolvedValue({ data: { items: [{ id: 'i1', product_id: 'p1', quantity: 1, price_etb: 10 }], subtotalEtb: 10 } });
    await cart.mergeGuestCart([]);
    await cart.mergeGuestCart([{ product_id: 'p2', quantity: 1 }, { product_id: 'p1', quantity: 1 }]);
  });

  it('orderService list track cancel status', async () => {
    const orders = await import('./orderService.js');
    await orders.previewCheckout('Ayder', ['SAVE']);
    await orders.previewCheckout('Ayder');
    await orders.createOrder({ deliveryZone: 'Ayder' }, 'k');
    await orders.getOrders({ status: 'pending' });
    await orders.getParentOrders({ q: 'x' });
    await orders.getOrder('o1');
    await orders.getParentOrder('o1');
    await orders.cancelOrder('o1', 'no');
    await orders.confirmOrder('o1');
    await orders.updateOrderStatus('o1', 'shipped', 'r');
    await orders.trackOrder('o1');
  });
});
