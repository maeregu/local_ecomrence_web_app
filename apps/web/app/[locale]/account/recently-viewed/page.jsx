'use client';

import Link from 'next/link';
import { History } from 'lucide-react';
import { ProductCard } from '../../../../components/product-card.jsx';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { DashboardCard, SectionHeader } from '../../../../components/dashboard/DashboardLayout.jsx';
import { useRecentlyViewed } from '../../../../hooks/useRecentlyViewed.js';

export default function AccountRecentlyViewedPage() {
  const { items, loading, clear } = useRecentlyViewed();

  if (loading) return <PageSkeleton cards={3} />;

  return (
    <>
      <SectionHeader
        title="Recently viewed"
        description="Pick up where you left off."
        action={(
          <div className="flex gap-2">
            <button type="button" onClick={clear} className="focus-ring h-11 rounded border border-ink/10 px-4 font-bold">Clear history</button>
            <Link href="/products" className="focus-ring h-11 rounded bg-leaf px-4 font-bold text-white">Continue shopping</Link>
          </div>
        )}
      />
      {items.length === 0 ? (
        <DashboardCard className="text-center">
          <History className="mx-auto text-ink/40" size={48} aria-hidden="true" />
          <p className="mt-3 font-semibold text-ink/65">No recently viewed products yet.</p>
        </DashboardCard>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
      )}
    </>
  );
}
