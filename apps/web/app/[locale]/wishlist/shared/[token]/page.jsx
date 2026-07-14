import Link from 'next/link';
import { serverRequest } from '../../../../../lib/apiClient.js';
import { ProductCard } from '../../../../../components/product-card';

export async function generateMetadata({ params }) {
  const { token } = await params;
  try {
    const { collection } = await serverRequest(`/api/marketplace/wishlist/shared/${token}`);
    return { title: `${collection.name} | Shared Wishlist` };
  } catch {
    return { title: 'Shared Wishlist' };
  }
}

export default async function SharedWishlistPage({ params }) {
  const { token } = await params;
  let collection;
  let items = [];
  try {
    const result = await serverRequest(`/api/marketplace/wishlist/shared/${token}`);
    collection = result.collection;
    items = result.data;
  } catch {
    return (
      <main className="mx-auto max-w-7xl px-4 py-6">
        <p className="text-ink/60">This shared wishlist is unavailable. <Link href="/products" className="font-bold text-leaf">Browse products</Link></p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="text-3xl font-black">{collection.name}</h1>
      <p className="mt-2 text-ink/65">Shared wishlist · {items.length} items</p>
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {items.map((product) => <ProductCard key={product.id} product={product} />)}
      </div>
    </main>
  );
}
