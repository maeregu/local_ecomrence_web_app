'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AuthGuard } from '../../../../components/guards/AuthGuard.jsx';
import { OrderTimeline } from '../../../../components/orders/OrderTimeline.jsx';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { DashboardLayout } from '../../../../components/dashboard/DashboardLayout.jsx';
import { useOrder } from '../../../../hooks/useOrder.js';
import { useCart } from '../../../../context/CartContext.jsx';
import { formatEtb } from '../../../../lib/format.js';
import { AnalyticsEvents, trackEvent } from '../../../../lib/analytics.js';
import * as marketplaceService from '../../../../services/marketplaceService.js';

export default function OrderDetailPage({ params }) {
  const { id } = use(params);
  return (
    <AuthGuard>
      <DashboardLayout>
        <OrderDetail id={id} />
      </DashboardLayout>
    </AuthGuard>
  );
}

function OrderDetail({ id }) {
  const router = useRouter();
  const { order, loading, cancelOrder } = useOrder(id);
  const cart = useCart();
  const [cancelling, setCancelling] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [messaging, setMessaging] = useState(false);

  useEffect(() => {
    if (order) trackEvent(AnalyticsEvents.ORDER_VIEWED, { orderId: order.id });
  }, [order]);

  if (loading) return <PageSkeleton cards={0} />;
  if (!order) return null;

  async function handleCancel() {
    setCancelling(true);
    try {
      await cancelOrder('Cancelled by customer');
    } finally {
      setCancelling(false);
    }
  }

  async function handleReorder() {
    setReordering(true);
    try {
      for (const item of items) {
        if (item.product_id) {
          await cart.addToCart({ id: item.product_id, name: item.name_snapshot }, item.quantity);
        }
      }
    } finally {
      setReordering(false);
    }
  }

  async function handleMessageVendor() {
    setMessaging(true);
    try {
      const conv = await marketplaceService.createConversation({ orderId: order.id, subject: `Order ${order.order_number}` });
      router.push(`/account/messages/${conv.id}`);
    } finally {
      setMessaging(false);
    }
  }

  const items = Array.isArray(order.items) ? order.items : [];

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black">Order {order.order_number}</h1>
          <p className="text-ink/65">{order.business_name} · <span className="capitalize">{order.status}</span></p>
        </div>
        <div className="flex flex-wrap gap-2">
          <LoadingButton loading={messaging} onClick={handleMessageVendor} className="focus-ring h-11 rounded border border-ink/10 px-4 font-bold">
            Message vendor
          </LoadingButton>
          <LoadingButton loading={reordering} onClick={handleReorder} className="focus-ring h-11 rounded bg-leaf px-4 font-bold text-white">
            Reorder
          </LoadingButton>
          <Link href="/account/orders" className="focus-ring h-11 rounded border border-ink/10 px-4 font-bold">Back to orders</Link>
        </div>
      </div>

      <section className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="rounded border border-ink/10 bg-white p-4 shadow-soft">
          <h2 className="font-black">Items</h2>
          <div className="mt-3 divide-y divide-ink/10">
            {items.map((item) => (
              <div key={item.id} className="flex justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-bold">{item.name_snapshot}</p>
                  <p className="text-ink/60">Qty {item.quantity}</p>
                </div>
                <p className="font-bold">{formatEtb(Number(item.unit_price_etb) * item.quantity)}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 space-y-2 border-t border-ink/10 pt-4 text-sm">
            <Row label="Subtotal" value={formatEtb(order.subtotal_etb)} />
            <Row label="Delivery" value={formatEtb(order.delivery_fee_etb)} />
            <Row label="Total" value={formatEtb(order.total_etb)} strong />
          </div>
        </div>

        <aside className="space-y-4">
          <div className="rounded border border-ink/10 bg-white p-4 shadow-soft">
            <h2 className="font-black">Vendor</h2>
            <p className="mt-2 text-sm font-bold">{order.business_name}</p>
          </div>
          <div className="rounded border border-ink/10 bg-white p-4 shadow-soft">
            <h2 className="font-black">Delivery</h2>
            <p className="mt-2 text-sm text-ink/70">{order.delivery_address}</p>
            <p className="mt-1 text-sm font-semibold">{order.delivery_zone}</p>
            <p className="mt-2 text-sm capitalize">Payment: {String(order.payment_method).replace(/_/g, ' ')}</p>
          </div>
          <div className="rounded border border-ink/10 bg-white p-4 shadow-soft">
            <h2 className="mb-3 font-black">Status history</h2>
            <OrderTimeline timeline={order.timeline} currentStatus={order.status} />
          </div>
          {['pending', 'confirmed'].includes(order.status) && (
            <LoadingButton loading={cancelling} onClick={handleCancel} className="focus-ring h-11 w-full rounded border border-clay/20 bg-clay/10 font-bold text-clay">
              Cancel order
            </LoadingButton>
          )}
        </aside>
      </section>
    </>
  );
}

function Row({ label, value, strong }) {
  return <div className={`flex justify-between ${strong ? 'font-black' : ''}`}><span>{label}</span><span>{value}</span></div>;
}
