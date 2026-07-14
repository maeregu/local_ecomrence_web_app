import { ArrowRight, BadgeCheck, Bike, ShieldCheck, Signal } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '../../i18n/navigation.js';
import { api } from '../../lib/api';
import { ProductCard } from '../../components/product-card';

export default async function HomePage() {
  const t = await getTranslations('products');
  const tc = await getTranslations('common');
  const [featured, categories] = await Promise.all([
    api('/api/products?featured=true').catch(() => []),
    api('/api/products/categories').catch(() => [])
  ]);

  const collections = [
    { slug: 'featured', label: t('featuredCollection') },
    { slug: 'new-arrivals', label: t('newArrivals') },
    { slug: 'top-rated', label: t('topRated') },
    { slug: 'flash-deals', label: t('flashDeals') }
  ];

  return (
    <main>
      <section className="bg-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 lg:grid-cols-[1.15fr_0.85fr] lg:py-12">
          <div className="flex flex-col justify-center gap-6">
            <div className="w-fit rounded bg-saffron/25 px-3 py-1 text-sm font-bold text-clay">{t('heroBadge')}</div>
            <div className="space-y-4">
              <h1 className="max-w-3xl text-4xl font-black leading-tight tracking-normal sm:text-5xl">{t('heroTitle')}</h1>
              <p className="max-w-2xl text-lg text-ink/70">{t('heroDescription')}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/products" className="focus-ring flex h-12 items-center gap-2 rounded bg-leaf px-5 font-bold text-white">{t('browse')} <ArrowRight size={19} /></Link>
              <Link href="/auth?role=vendor" className="focus-ring flex h-12 items-center rounded border border-ink/15 px-5 font-bold">{t('startSelling')}</Link>
            </div>
            <div className="grid gap-3 text-sm sm:grid-cols-4">
              <Trust icon={<Bike />} label={t('trustDelivery')} />
              <Trust icon={<ShieldCheck />} label={t('trustSecurity')} />
              <Trust icon={<Signal />} label={t('trustBandwidth')} />
              <Trust icon={<BadgeCheck />} label={t('trustApproval')} />
            </div>
          </div>
          <div className="grid content-end gap-3">
            <div className="rounded border border-ink/10 bg-mist p-4">
              <p className="text-sm font-bold text-leaf">{tc('todayInMekelle')}</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {categories.slice(0, 6).map((category) => (
                  <Link key={category.id} href={`/products?category=${category.slug}`} className="rounded bg-white p-4 font-semibold shadow-soft hover:text-leaf">
                    {category.name}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black">{t('collections')}</h2>
            <p className="text-ink/65">{t('collectionsDescription')}</p>
          </div>
        </div>
        <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {collections.map(({ slug, label }) => (
            <Link key={slug} href={`/collections/${slug}`} className="focus-ring rounded border border-ink/10 bg-white p-4 font-bold shadow-soft hover:text-leaf">
              {label}
            </Link>
          ))}
        </div>
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black">{t('featured')}</h2>
            <p className="text-ink/65">{t('featuredDescription')}</p>
          </div>
          <Link href="/products" className="hidden font-bold text-leaf sm:block">{tc('viewAll')}</Link>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {featured.slice(0, 8).map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
      </section>
    </main>
  );
}

function Trust({ icon, label }) {
  return (
    <div className="flex items-center gap-2 rounded border border-ink/10 bg-mist p-3 font-semibold">
      <span className="text-leaf [&>svg]:h-5 [&>svg]:w-5">{icon}</span>
      {label}
    </div>
  );
}
