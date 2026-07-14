'use client';

import { use } from 'react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PageSkeleton } from '../../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminSectionHeader, StatusBadge } from '../../../../../components/admin/AdminLayout.jsx';
import { OrderTimeline } from '../../../../../components/orders/OrderTimeline.jsx';
import * as adminService from '../../../../../services/adminService.js';
import { formatEtb } from '../../../../../lib/format.js';

export default function AdminOrderDetailPage({ params }) {
  const { id } = use(params);
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminService.getOrder(id).then(setOrder).finally(() => setLoading(false));
  }, [id]);

  if (loading) return <PageSkeleton cards={1} />;
  if (!order) return null;

  return (
    <>
      <AdminSectionHeader title={`Order ${order.order_number}`} description={`${order.customer_name} · ${order.vendor_name}`} action={<Link href="/admin/orders" className="focus-ring h-11 rounded border border-ink/10 px-4 font-bold">Back</Link>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <AdminCard>
          <h2 className="font-black">Items</h2>
          <div className="mt-3 divide-y divide-ink/10">
            {(order.items || []).map((item) => (
              <div key={item.id} className="flex justify-between py-3 text-sm">
                <div><p className="font-bold">{item.name_snapshot}</p><p className="text-ink/60">Qty {item.quantity}</p></div>
                <p className="font-bold">{formatEtb(Number(item.unit_price_etb) * item.quantity)}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 font-black">Total: {formatEtb(order.total_etb)}</p>
          <p className="mt-2 text-sm text-ink/60">Payment: {order.payment_method} · {order.payment_status}</p>
        </AdminCard>
        <aside className="space-y-4">
          <AdminCard>
            <h2 className="font-black">Status</h2>
            <StatusBadge status={order.status} />
            <p className="mt-2 text-sm text-ink/60">Delivery: {order.delivery_zone}</p>
            <p className="text-sm text-ink/60">{order.delivery_address}</p>
          </AdminCard>
          <AdminCard>
            <h2 className="mb-3 font-black">Timeline</h2>
            <OrderTimeline timeline={order.timeline} currentStatus={order.status} />
          </AdminCard>
        </aside>
      </div>
    </>
  );
}
