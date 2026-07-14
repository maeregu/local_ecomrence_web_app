import Link from 'next/link';
import { serverRequest } from '../../../../lib/apiClient.js';
import { ProductCard } from '../../../../components/product-card';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  try {
    const { collection } = await serverRequest(`/api/marketplace/collections/${slug}`);
    return { title: `${collection.name} | Mekelle Market`, description: collection.description };
  } catch {
    return { title: 'Collection | Mekelle Market' };
  }
}

export default async function CollectionPage({ params, searchParams }) {
  const { slug } = await params;
  const sp = await searchParams;
  const page = sp?.page || '1';
  let collection;
  let items = [];
  try {
    const result = await serverRequest(`/api/marketplace/collections/${slug}?page=${page}`);
    collection = result.collection;
    items = result.data;
  } catch {
    return (
      <main className="mx-auto max-w-7xl px-4 py-6">
        <p className="text-ink/60">Collection not found. <Link href="/products" className="font-bold text-leaf">Browse products</Link></p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <div className="mb-6">
        <h1 className="text-3xl font-black">{collection.name}</h1>
        {collection.description && <p className="mt-2 text-ink/65">{collection.description}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {items.map((product) => <ProductCard key={product.id} product={product} />)}
      </div>
    </main>
  );
}
