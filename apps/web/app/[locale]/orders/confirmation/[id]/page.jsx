'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { AuthGuard } from '../../../../../components/guards/AuthGuard.jsx';
import { PageSkeleton } from '../../../../../components/ui/PageSkeleton.jsx';
import * as orderService from '../../../../../services/orderService.js';
import { formatEtb } from '../../../../../lib/format.js';

export default function OrderConfirmationPage({ params }) {
  const { id } = use(params);
  return (
    <AuthGuard>
      <Confirmation id={id} />
    </AuthGuard>
  );
}

function Confirmation({ id }) {
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    orderService.getParentOrder(id).then((data) => {
      if (active) setOrder(data);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [id]);

  if (loading) return <PageSkeleton cards={0} />;
  if (!order) return null;

  const vendorOrders = order.vendorOrders || [];

  return (
    <main className="mx-auto grid max-w-3xl place-items-center px-4 py-16">
      <div className="w-full rounded border border-ink/10 bg-white p-8 shadow-soft">
        <CheckCircle2 className="mx-auto text-leaf" size={52} />
        <h1 className="mt-4 text-center text-3xl font-black">Order confirmed</h1>
        <p className="mt-2 text-center text-ink/70">Order number <strong>{order.order_number}</strong></p>

        <div className="mt-6 space-y-3 text-sm">
          <Row label="Delivery address" value={order.delivery_address} />
          <Row label="Delivery zone" value={order.delivery_zone} />
          <Row label="Payment" value={String(order.payment_method).replace(/_/g, ' ')} />
          <Row label="Grand total" value={formatEtb(order.grand_total_etb)} strong />
          {order.estimated_delivery_minutes && (
            <p className="text-ink/65">Estimated delivery: up to {order.estimated_delivery_minutes} minutes</p>
          )}
        </div>

        <div className="mt-6 divide-y divide-ink/10 rounded border border-ink/10">
          {vendorOrders.map((vendorOrder) => (
            <div key={vendorOrder.id} className="p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-bold">{vendorOrder.business_name}</p>
                  <p className="text-sm text-ink/60">{vendorOrder.order_number}</p>
                </div>
                <p className="font-bold">{formatEtb(vendorOrder.total_etb)}</p>
              </div>
              <Link href={`/orders/${vendorOrder.id}`} className="focus-ring mt-2 inline-flex text-sm font-bold text-leaf">View shipment</Link>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/products" className="focus-ring h-11 rounded bg-leaf px-5 font-bold text-white">Continue shopping</Link>
          <Link href="/orders" className="focus-ring h-11 rounded border border-ink/10 px-5 font-bold">View all orders</Link>
        </div>
      </div>
    </main>
  );
}

function Row({ label, value, strong }) {
  return (
    <div className={`flex justify-between gap-4 ${strong ? 'text-lg font-black' : ''}`}>
      <span className="text-ink/60">{label}</span>
      <span className="text-right font-semibold capitalize">{value}</span>
    </div>
  );
}
