'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Package } from 'lucide-react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { DashboardCard, SectionHeader } from '../../../../components/dashboard/DashboardLayout.jsx';
import { useOrders } from '../../../../hooks/useOrders.js';
import { formatEtb } from '../../../../lib/format.js';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active', statuses: ['pending', 'confirmed', 'packed', 'shipped'] },
  { id: 'delivered', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' }
];

export default function AccountOrdersPage() {
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const status = filter === 'all' || filter === 'active' ? undefined : filter;
  const { orders, loading } = useOrders({ scope: 'parent', status, page, limit: 10, q: search, sort });

  const title = useMemo(() => FILTERS.find((item) => item.id === filter)?.label || 'Orders', [filter]);

  const visibleOrders = useMemo(() => {
    if (filter !== 'active') return orders;
    return orders.filter((order) => ['pending', 'confirmed', 'packed', 'shipped'].includes(order.status));
  }, [filter, orders]);

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <SectionHeader title={title} description="Track deliveries from Mekelle vendors." />

      <DashboardCard className="mb-4">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => { setFilter(item.id); setPage(1); }}
              className={`focus-ring h-10 rounded border px-4 text-sm font-bold ${filter === item.id ? 'border-leaf bg-leaf/10' : 'border-ink/10'}`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_180px]">
          <input
            type="search"
            value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1); }}
            placeholder="Search by order number or address"
            aria-label="Search orders"
            className="focus-ring h-11 rounded border border-ink/10 px-3"
          />
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value)}
            aria-label="Sort orders"
            className="focus-ring h-11 rounded border border-ink/10 px-3 font-bold"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="total_desc">Highest total</option>
            <option value="total_asc">Lowest total</option>
          </select>
        </div>
      </DashboardCard>

      <div className="space-y-3">
        {visibleOrders.length === 0 && (
          <DashboardCard className="text-center">
            <Package className="mx-auto text-ink/40" size={48} aria-hidden="true" />
            <p className="mt-3 font-semibold text-ink/65">No orders in this view yet.</p>
          </DashboardCard>
        )}
        {visibleOrders.map((order) => (
          <Link key={order.id} href={`/orders/confirmation/${order.id}`} className="focus-ring block rounded border border-ink/10 bg-white p-4 shadow-soft hover:border-leaf/30">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-black">{order.order_number}</p>
                <p className="text-sm text-ink/60">{new Date(order.created_at).toLocaleString()} · {order.vendor_order_count} vendor shipment(s)</p>
              </div>
              <div className="text-right">
                <p className="font-black">{formatEtb(order.grand_total_etb)}</p>
                <p className="text-sm font-bold capitalize text-leaf">{order.status}</p>
              </div>
            </div>
          </Link>
        ))}
      </div>

      <div className="mt-4 flex gap-2">
        <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className="focus-ring h-10 rounded border border-ink/10 px-4 font-bold disabled:opacity-50">Previous</button>
        <button type="button" onClick={() => setPage((current) => current + 1)} className="focus-ring h-10 rounded border border-ink/10 px-4 font-bold">Next</button>
      </div>
    </>
  );
}
