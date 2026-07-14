'use client';

import Link from 'next/link';
import { useDashboard } from '../../../hooks/useDashboard.js';
import { PageSkeleton } from '../../../components/ui/PageSkeleton.jsx';
import { DashboardCard, SectionHeader, StatCard } from '../../../components/dashboard/DashboardLayout.jsx';
import { formatEtb } from '../../../lib/format.js';

export default function AccountOverviewPage() {
  const { data, loading } = useDashboard();

  if (loading && !data) return <PageSkeleton cards={4} />;

  const stats = data?.stats || {};

  return (
    <>
      <SectionHeader
        title={`Welcome back, ${data?.welcomeName || 'there'}`}
        description="Your Mekelle Market account at a glance."
        action={<Link href="/products" className="focus-ring h-11 rounded bg-leaf px-4 font-bold text-white">Continue shopping</Link>}
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active orders" value={stats.activeOrders ?? 0} href="/account/orders" />
        <StatCard label="Completed orders" value={stats.completedOrders ?? 0} href="/account/orders" />
        <StatCard label="Wishlist items" value={stats.wishlistCount ?? 0} href="/account/wishlist" />
        <StatCard label="Saved addresses" value={stats.addressCount ?? 0} href="/account/addresses" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <DashboardCard>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-black">Recent purchases</h2>
            <Link href="/account/orders" className="text-sm font-bold text-leaf">View all</Link>
          </div>
          <div className="space-y-2">
            {(data?.recentPurchases || []).length === 0 ? (
              <p className="text-sm text-ink/60">No orders yet.</p>
            ) : data.recentPurchases.map((order) => (
              <Link key={order.id} href={`/orders/confirmation/${order.id}`} className="focus-ring block rounded border border-ink/10 p-3 hover:border-leaf/30">
                <div className="flex justify-between gap-2 text-sm">
                  <span className="font-bold">{order.order_number}</span>
                  <span className="font-black">{formatEtb(order.grand_total_etb)}</span>
                </div>
                <p className="mt-1 text-xs capitalize text-ink/60">{order.status} · {new Date(order.created_at).toLocaleDateString()}</p>
              </Link>
            ))}
          </div>
        </DashboardCard>

        <DashboardCard>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-black">Notifications</h2>
            <Link href="/account/notifications" className="text-sm font-bold text-leaf">
              {stats.unreadNotifications ? `${stats.unreadNotifications} unread` : 'View all'}
            </Link>
          </div>
          <div className="space-y-2">
            {(data?.recentNotifications || []).length === 0 ? (
              <p className="text-sm text-ink/60">You are all caught up.</p>
            ) : data.recentNotifications.map((item) => (
              <div key={item.id} className={`rounded border p-3 text-sm ${item.is_read ? 'border-ink/10' : 'border-leaf/20 bg-leaf/5'}`}>
                <p className="font-semibold capitalize text-ink/50">{item.category}</p>
                <p className="mt-1">{item.message}</p>
              </div>
            ))}
          </div>
        </DashboardCard>

        <DashboardCard className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-black">Recently viewed</h2>
            <Link href="/account/recently-viewed" className="text-sm font-bold text-leaf">View all</Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(data?.recentlyViewed || []).length === 0 ? (
              <p className="text-sm text-ink/60 sm:col-span-2 lg:col-span-3">Browse products to build your history.</p>
            ) : data.recentlyViewed.map((product) => (
              <Link key={product.id} href={`/products/${product.slug}`} className="focus-ring rounded border border-ink/10 p-3 hover:border-leaf/30">
                <p className="line-clamp-2 font-bold">{product.name}</p>
                <p className="mt-1 text-sm font-black">{formatEtb(product.price_etb)}</p>
              </Link>
            ))}
          </div>
        </DashboardCard>
      </div>
    </>
  );
}
