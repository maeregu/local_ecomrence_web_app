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

describe('cartService', () => {
  beforeEach(async () => {
    vi.resetModules();
    const api = await import('../lib/apiClient.js');
    api.get.mockResolvedValue({ data: { items: [{ id: '1', product_id: 'p', quantity: 2, price_etb: 50 }], subtotalEtb: 100 } });
    api.post.mockResolvedValue({ data: { items: [], subtotalEtb: 0 } });
  });

  it('normalizes cart subtotal', async () => {
    const { getCart, normalizeCart } = await import('./cartService.js');
    const cart = await getCart();
    expect(cart.subtotalEtb).toBe(100);
    expect(normalizeCart({ items: [{ price_etb: 10, quantity: 3 }] }).subtotalEtb).toBe(30);
  });
});

describe('authService', () => {
  beforeEach(async () => {
    vi.resetModules();
    const api = await import('../lib/apiClient.js');
    api.post.mockResolvedValue({ data: { token: 't', user: { id: 1 } } });
    api.get.mockResolvedValue({ data: { id: 1, role: 'customer' } });
  });

  it('login saves token', async () => {
    const token = await import('../lib/token.js');
    const { login } = await import('./authService.js');
    const data = await login({ email: 'a@b.com', password: 'x' });
    expect(data.token).toBe('t');
    expect(token.saveToken).toHaveBeenCalledWith('t');
  });

  it('getProfile returns me', async () => {
    const { getProfile } = await import('./authService.js');
    const me = await getProfile();
    expect(me.role).toBe('customer');
  });
});

describe('orderService', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const api = await import('../lib/apiClient.js');
    api.get.mockResolvedValue({ data: { id: 'o1' } });
    api.post.mockResolvedValue({ data: { id: 'o2' } });
  });

  it('createOrder sends Idempotency-Key', async () => {
    const { post } = await import('../lib/apiClient.js');
    const { createOrder } = await import('./orderService.js');
    await createOrder({ deliveryZone: 'Ayder' }, 'key-1');
    expect(post).toHaveBeenCalledWith(
      '/api/orders/checkout',
      { deliveryZone: 'Ayder' },
      expect.objectContaining({ headers: { 'Idempotency-Key': 'key-1' } })
    );
  });
});
