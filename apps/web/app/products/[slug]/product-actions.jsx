'use client';

import { ShoppingCart } from 'lucide-react';
import { useCart } from '../../../components/cart-provider';

export function AddToCartButton({ product }) {
  const cart = useCart();
  return (
    <button type="button" onClick={() => cart.add(product)} className="focus-ring flex h-12 w-full items-center justify-center gap-2 rounded bg-leaf px-4 font-bold text-white sm:w-fit">
      <ShoppingCart size={19} /> Add to cart
    </button>
  );
}
