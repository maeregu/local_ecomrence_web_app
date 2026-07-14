'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Heart, Plus, Star } from 'lucide-react';
import { formatEtb } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useWishlistContext } from '../context/WishlistContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { CartQuantityControls } from './cart/CartQuantityControls.jsx';
import { LoadingSpinner } from './ui/LoadingSpinner.jsx';
import { useError } from './providers/ErrorProvider';

export function ProductCard({ product, wishlistSaved, onWishlistToggle }) {
  const cart = useCart();
  const { user } = useAuth();
  const wishlist = useWishlistContext();
  const { handleError } = useError();
  const cartItem = cart.getItemByProductId(product.id);
  const syncing = cart.isSyncing(product.id);
  const saved = wishlistSaved ?? (user?.role === 'customer' ? wishlist?.isSaved(product.id) : false);

  async function addToCart() {
    await cart.addToCart(product, 1);
  }

  async function toggleWishlist() {
    if (onWishlistToggle) {
      onWishlistToggle();
      return;
    }
    if (!user || user.role !== 'customer') {
      handleError(new Error('Sign in as a customer to save products to your wishlist.'));
      return;
    }
    try {
      await wishlist.toggle(product.id);
    } catch (error) {
      handleError(error);
    }
  }

  return (
    <article className="overflow-hidden rounded border border-ink/10 bg-white shadow-soft">
      <Link href={`/products/${product.slug}`} className="block">
        <div className="relative aspect-[4/3] bg-mist">
          <Image src={product.image_url || '/placeholder-product.svg'} alt={product.name} fill className="object-cover" sizes="(max-width: 768px) 50vw, 25vw" />
        </div>
      </Link>
      <div className="space-y-3 p-3">
        <div>
          <p className="text-xs font-semibold uppercase text-leaf">{product.business_name}</p>
          <Link href={`/products/${product.slug}`} className="line-clamp-2 font-semibold hover:text-leaf">{product.name}</Link>
        </div>
        <div className="flex items-center justify-between gap-2">
          <strong>{formatEtb(product.price_etb)}</strong>
          <span className="flex items-center gap-1 text-sm text-ink/65"><Star size={15} className="fill-saffron text-saffron" />{product.rating || 0}</span>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            title={saved ? 'Remove from wishlist' : 'Add to wishlist'}
            aria-pressed={saved}
            onClick={toggleWishlist}
            className={`focus-ring grid h-10 w-10 place-items-center rounded border ${saved ? 'border-clay bg-clay text-white' : 'border-ink/10'}`}
          >
            <Heart size={18} className={saved ? 'fill-white' : ''} />
          </button>
          {cartItem ? (
            <CartQuantityControls
              compact
              quantity={cartItem.quantity}
              stock={cartItem.stock}
              syncing={syncing}
              onDecrease={() => cart.updateQuantity(cartItem.id, cartItem.quantity - 1)}
              onIncrease={() => cart.updateQuantity(cartItem.id, cartItem.quantity + 1)}
            />
          ) : (
            <button
              type="button"
              disabled={syncing || cart.loading}
              onClick={addToCart}
              className="focus-ring flex h-10 flex-1 items-center justify-center gap-2 rounded bg-leaf px-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {syncing ? <LoadingSpinner size={18} /> : <Plus size={18} />}
              {syncing ? 'Adding' : 'Add'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
