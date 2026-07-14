'use client';

import Link from 'next/link';
import { Bike, Clock3, Package, PackagePlus, Star, WalletCards } from 'lucide-react';
import { PageSkeleton } from '../../../components/ui/PageSkeleton.jsx';
import { VendorCard, VendorMetric, VendorSectionHeader } from '../../../components/vendor/VendorLayout.jsx';
import { useVendorDashboard } from '../../../hooks/useVendorDashboard.js';
import { formatEtb } from '../../../lib/format.js';

export default function VendorOverviewPage() {
  const { data, loading } = useVendorDashboard();

  if (loading && !data) return <PageSkeleton cards={4} />;

  const sales = data?.sales || {};
  const orders = data?.orders || {};
  const storeStatus = data?.storeStatus || 'pending';
  const pendingApproval = storeStatus !== 'approved';
  const rejected = storeStatus === 'rejected';

  if (pendingApproval) {
    return (
      <>
        <VendorSectionHeader
          title="Vendor application"
          description="Marketplace selling unlocks after an admin reviews your store."
        />
        <div className="rounded border border-saffron/30 bg-saffron/10 p-6">
          <div className="flex items-start gap-3">
            <Clock3 className="mt-0.5 text-saffron" size={28} />
            <div>
              <h2 className="text-xl font-black">
                {rejected ? 'Application rejected' : 'Waiting for admin approval'}
              </h2>
              <p className="mt-2 text-sm text-ink/75">
                {rejected
                  ? `${data?.businessName || 'Your store'} was not approved. Contact support or update your store details after an admin reopens the application.`
                  : `${data?.businessName || 'Your store'} is pending review. An admin will approve your signup before you can list products and sell.`}
              </p>
              <p className="mt-3 text-sm font-semibold capitalize text-ink/80">
                Status: {storeStatus}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href="/vendor/settings" className="focus-ring inline-flex h-11 items-center rounded bg-leaf px-4 font-bold text-white">
                  View store profile
                </Link>
                <Link href="/products" className="focus-ring inline-flex h-11 items-center rounded border border-ink/10 px-4 font-bold">
                  Browse marketplace
                </Link>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <VendorSectionHeader
        title="Vendor panel"
        description="Manage listings, delivery zones, stock, and incoming orders."
        action={<Link href="/vendor/products/new" className="focus-ring flex h-11 items-center gap-2 rounded bg-leaf px-4 font-bold text-white"><PackagePlus size={18} /> Add product</Link>}
      />

      <section className="mb-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <VendorMetric icon={<WalletCards />} label="Today's sales" value={formatEtb(sales.today || 0)} />
        <VendorMetric icon={<WalletCards />} label="Weekly sales" value={formatEtb(sales.weekly || 0)} />
        <VendorMetric icon={<WalletCards />} label="Monthly sales" value={formatEtb(sales.monthly || 0)} />
        <VendorMetric icon={<WalletCards />} label="Total revenue" value={formatEtb(sales.revenue || 0)} />
      </section>

      <section className="mb-6 grid gap-3 md:grid-cols-3">
        <VendorMetric icon={<Package />} label="Pending orders" value={orders.pending_orders ?? 0} />
        <VendorMetric icon={<Package />} label="Completed orders" value={orders.completed_orders ?? 0} />
        <VendorMetric icon={<Package />} label="Cancelled orders" value={orders.cancelled_orders ?? 0} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <VendorCard>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-black">Best selling products</h2>
            <Link href="/vendor/analytics" className="text-sm font-bold text-leaf">Analytics</Link>
          </div>
          <div className="space-y-2">
            {(data?.bestSellingProducts || []).length === 0 ? (
              <p className="text-sm text-ink/60">No sales data yet.</p>
            ) : data.bestSellingProducts.map((item) => (
              <div key={item.product_id} className="flex justify-between gap-2 rounded border border-ink/10 p-3 text-sm">
                <span className="font-bold">{item.name}</span>
                <span>{item.units_sold} sold · {formatEtb(item.revenue)}</span>
              </div>
            ))}
          </div>
        </VendorCard>

        <VendorCard>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-black">Low stock alerts</h2>
            <Link href="/vendor/inventory" className="text-sm font-bold text-leaf">Inventory</Link>
          </div>
          <div className="space-y-2">
            {(data?.lowStockAlerts || []).length === 0 ? (
              <p className="text-sm text-ink/60">All products are well stocked.</p>
            ) : data.lowStockAlerts.map((item) => (
              <div key={item.id} className="flex justify-between gap-2 rounded border border-clay/20 bg-clay/5 p-3 text-sm">
                <span className="font-bold">{item.name}</span>
                <span>{item.stock} left (threshold {item.low_stock_threshold})</span>
              </div>
            ))}
          </div>
        </VendorCard>

        <VendorCard>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-black">Recent reviews</h2>
            <Link href="/vendor/reviews" className="text-sm font-bold text-leaf">All reviews</Link>
          </div>
          <div className="space-y-2">
            {(data?.recentReviews || []).map((review) => (
              <div key={review.id} className="rounded border border-ink/10 p-3 text-sm">
                <div className="flex items-center gap-1 font-bold"><Star size={14} /> {review.rating}/5 · {review.product_name}</div>
                <p className="mt-1 text-ink/70">{review.comment || 'No comment'}</p>
              </div>
            ))}
            {(data?.recentReviews || []).length === 0 && <p className="text-sm text-ink/60">No reviews yet.</p>}
          </div>
        </VendorCard>

        <VendorCard>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-black">Delivery readiness</h2>
            <Link href="/vendor/delivery-zones" className="text-sm font-bold text-leaf">Zones</Link>
          </div>
          <div className="flex items-center gap-2 text-sm text-ink/70">
            <Bike size={18} />
            Configure kebeles and delivery fees so checkout can route local orders to your store.
          </div>
        </VendorCard>
      </div>
    </>
  );
}
