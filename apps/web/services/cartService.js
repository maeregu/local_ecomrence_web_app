import { del, get, patch, post } from '../lib/apiClient.js';

export function normalizeCart(data = {}) {
  const items = (data.items || []).map((item) => ({
    id: item.id,
    product_id: item.product_id,
    quantity: item.quantity,
    name: item.name,
    slug: item.slug,
    price_etb: item.price_etb,
    stock: item.stock,
    image_url: item.image_url,
    business_name: item.business_name
  }));
  const subtotalEtb = Number(data.subtotalEtb ?? items.reduce((sum, item) => sum + Number(item.price_etb) * item.quantity, 0));
  return { items, subtotalEtb };
}

export async function getCart() {
  const { data } = await get('/api/cart');
  return normalizeCart(data);
}

export async function addItem(productId, quantity = 1) {
  const { data } = await post('/api/cart/items', { productId, quantity });
  return normalizeCart(data);
}

export async function updateItem(itemId, quantity) {
  const { data } = await patch(`/api/cart/items/${itemId}`, { quantity });
  return normalizeCart(data);
}

export async function removeItem(itemId) {
  await del(`/api/cart/items/${itemId}`);
  return getCart();
}

export async function clearCart() {
  const cart = await getCart();
  if (!cart.items.length) return { items: [], subtotalEtb: 0 };
  await Promise.all(cart.items.map((item) => del(`/api/cart/items/${item.id}`)));
  return { items: [], subtotalEtb: 0 };
}

export async function mergeGuestCart(guestItems) {
  if (!guestItems.length) return getCart();

  const serverCart = await getCart();
  const serverProductIds = new Set(serverCart.items.map((item) => item.product_id));

  for (const guestItem of guestItems) {
    if (serverProductIds.has(guestItem.product_id)) continue;
    await addItem(guestItem.product_id, guestItem.quantity);
  }

  return getCart();
}
