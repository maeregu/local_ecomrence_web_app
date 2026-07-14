import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MapPin, PackageCheck, Star } from 'lucide-react';
import { getProductServer } from '../../../../services/productService.js';
import { serverRequest } from '../../../../lib/apiClient.js';
import { formatEtb } from '../../../../lib/format.js';
import { AddToCartButton } from './product-actions';
import { ProductViewTracker } from './product-view-tracker';
import { ProductCard } from '../../../../components/product-card';
import { ProductReviews } from '../../../../components/marketplace/ProductReviews.jsx';

const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const product = await getProductServer(slug).catch(() => null);
  if (!product) return { title: 'Product' };
  const description = (product.description || '').slice(0, 160);
  const image = product.image_url?.startsWith('http') ? product.image_url : `${SITE}${product.image_url || ''}`;
  return {
    title: `${product.name} | Mekelle Market`,
    description,
    alternates: { canonical: `${SITE}/products/${slug}` },
    openGraph: {
      title: product.name,
      description,
      images: image ? [{ url: image }] : [],
      type: 'website'
    },
    twitter: { card: 'summary_large_image', title: product.name, description }
  };
}

export default async function ProductDetailPage({ params }) {
  const { slug } = await params;
  const product = await getProductServer(slug).catch(() => null);
  if (!product) notFound();

  const [related, boughtTogether] = await Promise.all([
    serverRequest(`/api/marketplace/recommendations?productId=${product.id}&type=related`).then((r) => r.data).catch(() => []),
    serverRequest(`/api/marketplace/recommendations?productId=${product.id}&type=frequently_bought_together`).then((r) => r.data).catch(() => [])
  ]);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    image: product.image_url,
    offers: { '@type': 'Offer', price: product.price_etb, priceCurrency: 'ETB', availability: product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' },
    aggregateRating: product.review_count > 0 ? { '@type': 'AggregateRating', ratingValue: product.rating, reviewCount: product.review_count } : undefined
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <ProductViewTracker productId={product.id} />
      <section className="grid gap-6 rounded border border-ink/10 bg-white p-4 shadow-soft lg:grid-cols-[1fr_0.9fr]">
        <div className="relative aspect-[4/3] overflow-hidden rounded bg-mist">
          <Image src={product.image_url || '/placeholder-product.svg'} alt={product.name} fill className="object-cover" priority sizes="(max-width: 1024px) 100vw, 50vw" />
        </div>
        <div className="flex flex-col justify-center gap-4">
          <div>
            <p className="font-bold uppercase text-leaf">{product.business_name}</p>
            <h1 className="mt-1 text-3xl font-black">{product.name}</h1>
          </div>
          <div className="flex flex-wrap gap-3 text-sm">
            <span className="flex items-center gap-1 rounded bg-mist px-3 py-2"><Star size={16} className="fill-saffron text-saffron" aria-hidden="true" /> {product.rating} ({product.review_count} reviews)</span>
            <span className="flex items-center gap-1 rounded bg-mist px-3 py-2"><MapPin size={16} aria-hidden="true" /> {product.kebele || 'Mekelle'}</span>
            <span className="flex items-center gap-1 rounded bg-mist px-3 py-2"><PackageCheck size={16} aria-hidden="true" /> {product.stock} in stock</span>
          </div>
          <p className="text-4xl font-black text-clay">{formatEtb(product.price_etb)}</p>
          <p className="text-ink/70">{product.description}</p>
          <AddToCartButton product={product} />
        </div>
      </section>

      <ProductReviews productId={product.id} />

      {boughtTogether.length > 0 && (
        <section className="py-8">
          <h2 className="mb-4 text-2xl font-black">Frequently bought together</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{boughtTogether.slice(0, 4).map((item) => <ProductCard key={item.id} product={item} />)}</div>
        </section>
      )}

      <section className="py-8">
        <h2 className="mb-4 text-2xl font-black">Related products</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {related.filter((item) => item.id !== product.id).slice(0, 4).map((item) => <ProductCard key={item.id} product={item} />)}
        </div>
      </section>
    </main>
  );
}
