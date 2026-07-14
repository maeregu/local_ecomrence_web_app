'use client';

import { useState } from 'react';
import Link from 'next/link';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { VendorCard, VendorSectionHeader } from '../../../../components/vendor/VendorLayout.jsx';
import { useVendorOrders } from '../../../../hooks/useVendorOrders.js';
import { formatEtb } from '../../../../lib/format.js';

const STATUSES = ['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'];

export default function VendorOrdersPage() {
  const [status, setStatus] = useState('pending');
  const [search, setSearch] = useState('');
  const { items, loading, updateStatus } = useVendorOrders({ status, q: search });
  const [updatingId, setUpdatingId] = useState(null);

  if (loading) return <PageSkeleton cards={0} />;

  const flow = { pending: 'confirmed', confirmed: 'packed', packed: 'shipped', shipped: 'delivered' };

  async function advance(order) {
    const next = flow[order.status];
    if (!next) return;
    setUpdatingId(order.id);
    try {
      await updateStatus(order.id, next, { reason: `Marked ${next} by vendor` });
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <>
      <VendorSectionHeader title="Orders" description="Fulfill incoming customer orders." />
      <VendorCard className="mb-4">
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((item) => (
            <button key={item} type="button" onClick={() => setStatus(item)} className={`focus-ring h-9 rounded border px-3 text-sm font-bold capitalize ${status === item ? 'border-leaf bg-leaf/10' : 'border-ink/10'}`}>{item}</button>
          ))}
        </div>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search orders" aria-label="Search orders" className="focus-ring mt-3 h-11 w-full rounded border border-ink/10 px-3" />
      </VendorCard>
      <VendorCard className="divide-y divide-ink/10">
        {items.length === 0 && <p className="text-sm text-ink/65">No {status} orders right now.</p>}
        {items.map((order) => (
          <div key={order.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
            <div>
              <p className="font-bold">{order.order_number}</p>
              <p className="text-sm text-ink/60">{order.customer_name} · {formatEtb(order.total_etb)}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-mist px-3 py-1 text-sm font-bold capitalize">{order.status}</span>
              {flow[order.status] && (
                <LoadingButton loading={updatingId === order.id} onClick={() => advance(order)} className="focus-ring h-9 rounded bg-leaf px-3 text-sm font-bold text-white">Advance</LoadingButton>
              )}
              <Link href={`/vendor/orders/${order.id}`} className="focus-ring h-9 rounded border border-ink/10 px-3 text-sm font-bold">View</Link>
            </div>
          </div>
        ))}
      </VendorCard>
    </>
  );
}
