import Link from 'next/link';
import { Heart } from 'lucide-react';

export const metadata = { title: 'Wishlist | Mekelle Market' };

export default function WishlistPage() {
  return (
    <main className="mx-auto grid max-w-2xl place-items-center px-4 py-16">
      <div className="w-full rounded border border-ink/10 bg-white p-8 text-center shadow-soft">
        <Heart className="mx-auto text-clay" size={48} />
        <h1 className="mt-4 text-3xl font-black">Wishlist</h1>
        <p className="mt-2 text-ink/70">The API includes wishlist endpoints. Connect a signed-in customer token to persist saved products across devices.</p>
        <Link href="/products" className="focus-ring mt-6 inline-flex h-11 items-center rounded bg-leaf px-5 font-bold text-white">Browse products</Link>
      </div>
    </main>
  );
}
