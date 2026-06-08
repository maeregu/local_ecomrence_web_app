import Image from 'next/image';
import { notFound } from 'next/navigation';
import { MapPin, PackageCheck, Star } from 'lucide-react';
import { api, formatEtb } from '../../../lib/api';
import { AddToCartButton } from './product-actions';
import { ProductCard } from '../../../components/product-card';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const product = await api(`/api/products/${slug}`).catch(() => null);
  return { title: product ? `${product.name} | Mekelle Market` : 'Product' };
}

export default async function ProductDetailPage({ params }) {
  const { slug } = await params;
  const product = await api(`/api/products/${slug}`).catch(() => null);
  if (!product) notFound();
  const recommendations = await api(`/api/products/recommendations?category=${product.category_slug}`).catch(() => []);

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <section className="grid gap-6 rounded border border-ink/10 bg-white p-4 shadow-soft lg:grid-cols-[1fr_0.9fr]">
        <div className="relative aspect-[4/3] overflow-hidden rounded bg-mist">
          <Image src={product.image_url || '/placeholder-product.svg'} alt={product.name} fill className="object-cover" priority />
        </div>
        <div className="flex flex-col justify-center gap-4">
          <div>
            <p className="font-bold uppercase text-leaf">{product.business_name}</p>
            <h1 className="mt-1 text-3xl font-black">{product.name}</h1>
          </div>
          <div className="flex flex-wrap gap-3 text-sm">
            <span className="flex items-center gap-1 rounded bg-mist px-3 py-2"><Star size={16} className="fill-saffron text-saffron" /> {product.rating} ({product.review_count})</span>
            <span className="flex items-center gap-1 rounded bg-mist px-3 py-2"><MapPin size={16} /> {product.kebele || 'Mekelle'}</span>
            <span className="flex items-center gap-1 rounded bg-mist px-3 py-2"><PackageCheck size={16} /> {product.stock} in stock</span>
          </div>
          <p className="text-4xl font-black text-clay">{formatEtb(product.price_etb)}</p>
          <p className="text-ink/70">{product.description}</p>
          <AddToCartButton product={product} />
          <div className="rounded bg-saffron/20 p-3 text-sm text-ink/75">Cash on Delivery is the default payment option. Telebirr and CBE Birr hooks are prepared in checkout for future provider activation.</div>
        </div>
      </section>

      <section className="py-8">
        <h2 className="mb-4 text-2xl font-black">Recommended nearby</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {recommendations.filter((item) => item.id !== product.id).slice(0, 4).map((item) => <ProductCard key={item.id} product={item} />)}
        </div>
      </section>
    </main>
  );
}
