'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { Heart, Plus, Star } from 'lucide-react';
import { formatEtb } from '../lib/api';
import { useCart } from './cart-provider';

export function ProductCard({ product }) {
  const cart = useCart();
  const [saved, setSaved] = useState(false);
  const [added, setAdded] = useState(false);

  function addToCart() {
    cart.add(product);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1200);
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
            onClick={() => setSaved((current) => !current)}
            className={`focus-ring grid h-10 w-10 place-items-center rounded border ${saved ? 'border-clay bg-clay text-white' : 'border-ink/10'}`}
          >
            <Heart size={18} className={saved ? 'fill-white' : ''} />
          </button>
          <button type="button" onClick={addToCart} className="focus-ring flex h-10 flex-1 items-center justify-center gap-2 rounded bg-leaf px-3 font-semibold text-white">
            <Plus size={18} /> {added ? 'Added' : 'Add'}
          </button>
        </div>
      </div>
    </article>
  );
}
