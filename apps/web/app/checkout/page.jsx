'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2, CreditCard, Minus, Plus, Truck } from 'lucide-react';
import { formatEtb } from '../../lib/api';
import { useCart } from '../../components/cart-provider';

const zones = [
  { name: 'Kedamay Weyane', fee: 60 },
  { name: 'Ayder', fee: 90 },
  { name: 'Adi Haki', fee: 75 },
  { name: 'Quiha', fee: 120 }
];

export default function CheckoutPage() {
  const cart = useCart();
  const [zone, setZone] = useState(zones[0]);
  const [payment, setPayment] = useState('cash_on_delivery');
  const [confirmed, setConfirmed] = useState(false);
  const total = useMemo(() => cart.subtotal + zone.fee, [cart.subtotal, zone]);

  if (confirmed) {
    return (
      <main className="mx-auto grid max-w-2xl place-items-center px-4 py-16">
        <div className="w-full rounded border border-ink/10 bg-white p-8 text-center shadow-soft">
          <CheckCircle2 className="mx-auto text-leaf" size={52} />
          <h1 className="mt-4 text-3xl font-black">Order confirmation ready</h1>
          <p className="mt-2 text-ink/70">The live API can create this order when the customer is signed in. This demo cart keeps checkout usable even before login.</p>
          <button onClick={() => { cart.clear(); setConfirmed(false); }} className="focus-ring mt-6 h-11 rounded bg-leaf px-5 font-bold text-white">Finish</button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto grid max-w-7xl gap-5 px-4 py-6 lg:grid-cols-[1fr_380px]">
      <section className="rounded border border-ink/10 bg-white p-4 shadow-soft">
        <h1 className="text-2xl font-black">Checkout</h1>
        <div className="mt-4 divide-y divide-ink/10">
          {cart.items.length === 0 && <p className="py-8 text-ink/65">Your cart is empty. Add products from Mekelle vendors to continue.</p>}
          {cart.items.map((item) => (
            <div key={item.id} className="flex items-center gap-3 py-4">
              <div className="h-16 w-16 rounded bg-mist" />
              <div className="min-w-0 flex-1">
                <p className="font-bold">{item.name}</p>
                <p className="text-sm text-ink/60">{formatEtb(item.price_etb)}</p>
              </div>
              <div className="flex items-center gap-2">
                <button title="Decrease quantity" onClick={() => cart.update(item.id, item.quantity - 1)} className="focus-ring grid h-9 w-9 place-items-center rounded border border-ink/10"><Minus size={16} /></button>
                <span className="w-6 text-center font-bold">{item.quantity}</span>
                <button title="Increase quantity" onClick={() => cart.update(item.id, item.quantity + 1)} className="focus-ring grid h-9 w-9 place-items-center rounded border border-ink/10"><Plus size={16} /></button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <aside className="h-fit rounded border border-ink/10 bg-white p-4 shadow-soft">
        <h2 className="font-black">Delivery and payment</h2>
        <label className="mt-4 block text-sm font-bold">Delivery zone</label>
        <select className="focus-ring mt-1 h-11 w-full rounded border border-ink/10 px-3" value={zone.name} onChange={(event) => setZone(zones.find((item) => item.name === event.target.value))}>
          {zones.map((item) => <option key={item.name}>{item.name}</option>)}
        </select>
        <label className="mt-4 block text-sm font-bold">Address detail</label>
        <textarea className="focus-ring mt-1 min-h-24 w-full rounded border border-ink/10 p-3" placeholder="House number, nearby landmark, phone backup" />
        <div className="mt-4 grid gap-2">
          <Payment label="Cash on Delivery" value="cash_on_delivery" active={payment} setActive={setPayment} icon={<Truck />} />
          <Payment label="Telebirr placeholder" value="telebirr" active={payment} setActive={setPayment} icon={<CreditCard />} />
          <Payment label="CBE Birr placeholder" value="cbe_birr" active={payment} setActive={setPayment} icon={<CreditCard />} />
        </div>
        <div className="mt-5 space-y-2 border-t border-ink/10 pt-4 text-sm">
          <Row label="Subtotal" value={formatEtb(cart.subtotal)} />
          <Row label="Delivery" value={formatEtb(zone.fee)} />
          <Row label="Total" value={formatEtb(total)} strong />
        </div>
        <button disabled={!cart.items.length} onClick={() => setConfirmed(true)} className="focus-ring mt-5 h-12 w-full rounded bg-ink px-4 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">Confirm order</button>
      </aside>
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
