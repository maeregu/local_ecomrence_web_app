'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { PageSkeleton } from '../../../../../components/ui/PageSkeleton.jsx';
import { LoadingButton } from '../../../../../components/ui/LoadingButton.jsx';
import { VendorCard, VendorSectionHeader } from '../../../../../components/vendor/VendorLayout.jsx';
import { OrderTimeline } from '../../../../../components/orders/OrderTimeline.jsx';
import { useVendorOrder } from '../../../../../hooks/useVendorOrders.js';
import { formatEtb } from '../../../../../lib/format.js';

export default function VendorOrderDetailPage({ params }) {
  const { id } = use(params);
  const { order, loading, updateStatus } = useVendorOrder(id);
  const [note, setNote] = useState('');
  const [updating, setUpdating] = useState(false);

  if (loading) return <PageSkeleton cards={1} />;
  if (!order) return null;

  const flow = { pending: 'confirmed', confirmed: 'packed', packed: 'shipped', shipped: 'delivered' };
  const next = flow[order.status];

  async function advance() {
    if (!next) return;
    setUpdating(true);
    try {
      await updateStatus(next, { reason: `Marked ${next} by vendor`, shipmentNote: note || undefined });
    } finally {
      setUpdating(false);
    }
  }

  function printSlip() {
    window.print();
  }

  const items = Array.isArray(order.items) ? order.items : [];

  return (
    <>
      <VendorSectionHeader title={`Order ${order.order_number}`} description={`${order.customer_name} · ${order.status}`} action={<Link href="/vendor/orders" className="focus-ring h-11 rounded border border-ink/10 px-4 font-bold">Back</Link>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <VendorCard>
          <h2 className="font-black">Items</h2>
          <div className="mt-3 divide-y divide-ink/10">
            {items.map((item) => (
              <div key={item.id} className="flex justify-between gap-3 py-3 text-sm">
                <div><p className="font-bold">{item.name_snapshot}</p><p className="text-ink/60">Qty {item.quantity}</p></div>
                <p className="font-bold">{formatEtb(Number(item.unit_price_etb) * item.quantity)}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 font-black">Total: {formatEtb(order.total_etb)}</p>
        </VendorCard>
        <aside className="space-y-4">
          <VendorCard>
            <h2 className="font-black">Customer</h2>
            <p className="mt-2 text-sm font-bold">{order.customer_name}</p>
            <p className="text-sm text-ink/60">{order.customer_phone}</p>
          </VendorCard>
          <VendorCard>
            <h2 className="font-black">Delivery</h2>
            <p className="mt-2 text-sm text-ink/70">{order.delivery_address}</p>
            <p className="mt-1 text-sm font-semibold">{order.delivery_zone}</p>
          </VendorCard>
          <VendorCard>
            <h2 className="mb-3 font-black">Timeline</h2>
            <OrderTimeline timeline={order.timeline} currentStatus={order.status} />
          </VendorCard>
          <VendorCard>
            <label className="block text-sm font-bold">Shipment note<textarea value={note} onChange={(e) => setNote(e.target.value)} className="focus-ring mt-1 min-h-20 w-full rounded border border-ink/10 px-3 py-2 font-normal" /></label>
            <div className="mt-3 flex flex-wrap gap-2">
              {next && <LoadingButton loading={updating} onClick={advance} className="focus-ring h-10 rounded bg-leaf px-3 text-sm font-bold text-white">Mark {next}</LoadingButton>}
              <button type="button" onClick={printSlip} className="focus-ring h-10 rounded border border-ink/10 px-3 text-sm font-bold">Print packing slip</button>
            </div>
          </VendorCard>
        </aside>
      </div>
    </>
  );
}
