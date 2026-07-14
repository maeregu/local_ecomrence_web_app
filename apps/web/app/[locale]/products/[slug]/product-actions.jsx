'use client';

import { ShoppingCart } from 'lucide-react';
import { useCart } from '../../../../context/CartContext.jsx';
import { CartQuantityControls } from '../../../../components/cart/CartQuantityControls.jsx';
import { LoadingSpinner } from '../../../../components/ui/LoadingSpinner.jsx';

export function AddToCartButton({ product }) {
  const cart = useCart();
  const cartItem = cart.getItemByProductId(product.id);
  const syncing = cart.isSyncing(product.id);

  if (cartItem) {
    return (
      <CartQuantityControls
        quantity={cartItem.quantity}
        stock={cartItem.stock}
        syncing={syncing}
        onDecrease={() => cart.updateQuantity(cartItem.id, cartItem.quantity - 1)}
        onIncrease={() => cart.updateQuantity(cartItem.id, cartItem.quantity + 1)}
      />
    );
  }

  return (
    <button
      type="button"
      disabled={syncing || cart.loading}
      onClick={() => cart.addToCart(product, 1)}
      className="focus-ring flex h-12 w-full items-center justify-center gap-2 rounded bg-leaf px-4 font-bold text-white disabled:cursor-not-allowed disabled:opacity-60 sm:w-fit"
    >
      {syncing ? <LoadingSpinner size={19} /> : <ShoppingCart size={19} />}
      {syncing ? 'Adding...' : 'Add to cart'}
    </button>
  );
}
