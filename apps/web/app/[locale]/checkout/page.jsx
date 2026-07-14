'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { CreditCard, Truck } from 'lucide-react';
import { AuthGuard } from '../../../components/guards/AuthGuard.jsx';
import { CartQuantityControls } from '../../../components/cart/CartQuantityControls.jsx';
import { LoadingButton } from '../../../components/ui/LoadingButton.jsx';
import { PageSkeleton } from '../../../components/ui/PageSkeleton.jsx';
import { useCart } from '../../../context/CartContext.jsx';
import { useAuth } from '../../../context/AuthContext.jsx';
import { useCheckout } from '../../../hooks/useCheckout.js';
import { formatEtb } from '../../../lib/format.js';

const zones = [
  { name: 'Kedamay Weyane', fee: 60 },
  { name: 'Ayder', fee: 90 },
  { name: 'Adi Haki', fee: 75 },
  { name: 'Quiha', fee: 120 }
];

export default function CheckoutPage() {
  return (
    <AuthGuard>
      <CheckoutForm />
    </AuthGuard>
  );
}

function CheckoutForm() {
  const router = useRouter();
  const cart = useCart();
  const { user } = useAuth();
  const { preview, previewLoading, submitting, loadPreview, submitCheckout, promotionCodes, promoInput, setPromoInput, promoLoading, applyPromoCode, removePromoCode } = useCheckout();
  const [zone, setZone] = useState(zones[0]);
  const [payment, setPayment] = useState('cash_on_delivery');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (user && user.role !== 'customer') router.replace('/products');
  }, [user, router]);

  useEffect(() => {
    if (cart.items.length === 0) return undefined;
    loadPreview(zone.name);
    return undefined;
  }, [zone.name, loadPreview, cart.items.length]);

  const grandTotal = useMemo(() => preview?.grandTotalEtb ?? cart.subtotalEtb, [preview, cart.subtotalEtb]);
  const deliveryFee = useMemo(() => preview?.deliveryFeeEtb ?? zone.fee, [preview, zone.fee]);
  const discountEtb = preview?.discountEtb ?? 0;

  if (cart.loading) return <PageSkeleton cards={0} />;

  async function handleSubmit(event) {
    event.preventDefault();
    if (!address.trim()) return;
    await submitCheckout({
      deliveryZone: zone.name,
      deliveryAddress: address.trim(),
      paymentMethod: payment,
      customerNote: note.trim() || undefined
    });
  }

  return (
    <main className="mx-auto grid max-w-7xl gap-5 px-4 py-6 lg:grid-cols-[1fr_380px]">
      <section className="rounded border border-ink/10 bg-white p-4 shadow-soft">
        <h1 className="text-2xl font-black">Checkout</h1>
        <div className="mt-4 divide-y divide-ink/10">
          {cart.items.length === 0 && (
            <p className="py-8 text-ink/65">
              Your cart is empty. Add products from Mekelle vendors to continue.
              <button type="button" onClick={() => router.push('/products')} className="focus-ring ml-2 font-bold text-leaf">Browse products</button>
            </p>
          )}
          {cart.items.map((item) => (
            <div key={item.id} className="flex items-center gap-3 py-4">
              <div className="relative h-16 w-16 overflow-hidden rounded bg-mist">
                <Image src={item.image_url || '/placeholder-product.svg'} alt={item.name} fill className="object-cover" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase text-leaf">{item.business_name}</p>
                <p className="font-bold">{item.name}</p>
                <p className="text-sm text-ink/60">{formatEtb(item.price_etb)} each</p>
                <p className="text-sm font-semibold text-ink/75">Line total: {formatEtb(Number(item.price_etb) * item.quantity)}</p>
              </div>
              <CartQuantityControls
                quantity={item.quantity}
                stock={item.stock}
                syncing={cart.isSyncing(item.product_id)}
                onDecrease={() => cart.updateQuantity(item.id, item.quantity - 1)}
                onIncrease={() => cart.updateQuantity(item.id, item.quantity + 1)}
              />
            </div>
          ))}
        </div>
      </section>

      <form onSubmit={handleSubmit} className="h-fit rounded border border-ink/10 bg-white p-4 shadow-soft">
        <h2 className="font-black">Delivery and payment</h2>
        <label className="mt-4 block text-sm font-bold">Delivery zone</label>
        <select
          className="focus-ring mt-1 h-11 w-full rounded border border-ink/10 px-3"
          value={zone.name}
          onChange={(event) => setZone(zones.find((item) => item.name === event.target.value))}
        >
          {zones.map((item) => <option key={item.name}>{item.name}</option>)}
        </select>
        <label className="mt-4 block text-sm font-bold">Address detail</label>
        <textarea
          required
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          className="focus-ring mt-1 min-h-24 w-full rounded border border-ink/10 p-3"
          placeholder="House number, nearby landmark, phone backup"
        />
        <label className="mt-4 block text-sm font-bold">Order note (optional)</label>
        <input value={note} onChange={(event) => setNote(event.target.value)} className="focus-ring mt-1 h-11 w-full rounded border border-ink/10 px-3" placeholder="Delivery instructions" />
        <div className="mt-4 grid gap-2">
          <Payment label="Cash on Delivery" value="cash_on_delivery" active={payment} setActive={setPayment} icon={<Truck />} />
          <Payment label="Telebirr placeholder" value="telebirr" active={payment} setActive={setPayment} icon={<CreditCard />} />
          <Payment label="CBE Birr placeholder" value="cbe_birr" active={payment} setActive={setPayment} icon={<CreditCard />} />
        </div>
        <div className="mt-4 rounded border border-ink/10 bg-mist p-3">
          <p className="text-sm font-bold">Promotion codes</p>
          <div className="mt-2 flex gap-2">
            <input
              value={promoInput}
              onChange={(e) => setPromoInput(e.target.value)}
              placeholder="Enter code"
              aria-label="Promotion code"
              className="focus-ring h-10 min-w-0 flex-1 rounded border border-ink/10 px-3 text-sm uppercase"
            />
            <LoadingButton type="button" loading={promoLoading} onClick={() => applyPromoCode(zone.name)} className="focus-ring h-10 rounded bg-leaf px-4 text-sm font-bold text-white">Apply</LoadingButton>
          </div>
          {promotionCodes.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {promotionCodes.map((code) => (
                <span key={code} className="flex items-center gap-1 rounded bg-white px-2 py-1 text-xs font-bold">
                  {code}
                  <button type="button" onClick={() => removePromoCode(zone.name, code)} className="text-ink/50 hover:text-clay" aria-label={`Remove ${code}`}>×</button>
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="mt-5 space-y-2 border-t border-ink/10 pt-4 text-sm">
          <Row label="Subtotal" value={formatEtb(preview?.subtotalEtb ?? cart.subtotalEtb)} />
          <Row label="Delivery" value={previewLoading ? '...' : formatEtb(deliveryFee)} />
          {discountEtb > 0 && <Row label="Discount" value={`-${formatEtb(discountEtb)}`} />}
          <Row label="Grand total" value={previewLoading ? '...' : formatEtb(grandTotal)} strong />
          {preview?.estimatedDeliveryMinutes && (
            <p className="text-xs text-ink/60">Estimated delivery: up to {preview.estimatedDeliveryMinutes} minutes</p>
          )}
        </div>
        <LoadingButton
          type="submit"
          loading={submitting}
          loadingText="Placing order..."
          disabled={!cart.items.length || previewLoading || submitting}
          className="focus-ring mt-5 h-12 w-full rounded bg-ink px-4 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          Confirm order
        </LoadingButton>
      </form>
    </main>
  );
}

function Payment({ label, value, active, setActive, icon }) {
  return (
    <button type="button" onClick={() => setActive(value)} className={`focus-ring flex h-12 items-center gap-3 rounded border px-3 text-left font-semibold ${active === value ? 'border-leaf bg-leaf/10' : 'border-ink/10'}`}>
      <span className="text-leaf [&>svg]:h-5 [&>svg]:w-5">{icon}</span>{label}
    </button>
  );
}

function Row({ label, value, strong }) {
  return <div className={`flex justify-between ${strong ? 'text-lg font-black' : ''}`}><span>{label}</span><span>{value}</span></div>;
}
