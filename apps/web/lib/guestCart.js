const GUEST_CART_KEY = 'mekelle_guest_cart';

export function readGuestCart() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function writeGuestCart(items) {
  if (typeof window === 'undefined') return;
  if (!items.length) {
    localStorage.removeItem(GUEST_CART_KEY);
    return;
  }
  localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
}

export function clearGuestCart() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(GUEST_CART_KEY);
}

export function toGuestItem(product, quantity = 1) {
  return {
    id: `guest-${product.id}`,
    product_id: product.id,
    quantity,
    name: product.name,
    slug: product.slug,
    price_etb: product.price_etb,
    stock: product.stock,
    image_url: product.image_url,
    business_name: product.business_name
  };
}
