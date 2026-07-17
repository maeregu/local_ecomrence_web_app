'use client';

import { useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { VendorCard, VendorSectionHeader } from '../../../../components/vendor/VendorLayout.jsx';
import { useDeliveryZones } from '../../../../hooks/useDeliveryZones.js';
import { formatEtb } from '../../../../lib/format.js';

const EMPTY = { name: '', city: 'Mekelle', subCity: '', kebele: '', feeEtb: 0, minOrderEtb: 0, estimatedMinutes: 60, isActive: true };

export default function VendorDeliveryZonesPage() {
  const { zones, loading, save, remove } = useDeliveryZones();
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  if (loading) return <PageSkeleton cards={2} />;

  async function addZone(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await save([...zones, form]);
      setForm(EMPTY);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <VendorSectionHeader title="Delivery zones" description="Manage cities, kebeles, fees, and delivery times." />
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <VendorCard className="space-y-3">
          {zones.length === 0 && <p className="text-sm text-ink/65">No delivery zones configured.</p>}
          {zones.map((zone) => (
            <div key={zone.id} className="rounded border border-ink/10 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-black">{zone.name} {!zone.is_active && <span className="text-sm text-ink/50">(disabled)</span>}</p>
                  <p className="mt-1 text-sm text-ink/70">{zone.city}{zone.sub_city ? `, ${zone.sub_city}` : ''}{zone.kebele ? ` · ${zone.kebele}` : ''}</p>
                  <p className="mt-1 text-sm">Fee {formatEtb(zone.fee_etb)} · Min {formatEtb(zone.min_order_etb)} · {zone.estimated_minutes} min</p>
                </div>
                <button type="button" onClick={() => remove(zone.id)} className="focus-ring rounded border border-clay/20 px-3 py-1 text-xs font-bold text-clay">Delete</button>
              </div>
            </div>
          ))}
        </VendorCard>
        <VendorCard>
          <h2 className="mb-3 font-black">Add zone</h2>
          <form onSubmit={addZone} className="grid gap-2">
            <Input label="Zone name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
            <Input label="City" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} required />
            <Input label="Sub-city" value={form.subCity} onChange={(e) => setForm((f) => ({ ...f, subCity: e.target.value }))} />
            <Input label="Kebele" value={form.kebele} onChange={(e) => setForm((f) => ({ ...f, kebele: e.target.value }))} />
            <Input label="Fee (ETB)" type="number" min="0" value={form.feeEtb} onChange={(e) => setForm((f) => ({ ...f, feeEtb: Number(e.target.value) }))} required />
            <Input label="Minimum order (ETB)" type="number" min="0" value={form.minOrderEtb} onChange={(e) => setForm((f) => ({ ...f, minOrderEtb: Number(e.target.value) }))} />
            <Input label="Estimated minutes" type="number" min="1" value={form.estimatedMinutes} onChange={(e) => setForm((f) => ({ ...f, estimatedMinutes: Number(e.target.value) }))} required />
            <LoadingButton type="submit" loading={saving} className="focus-ring mt-2 h-11 rounded bg-leaf px-4 font-bold text-white">Add zone</LoadingButton>
          </form>
        </VendorCard>
      </div>
    </>
  );
}

function Input({ label, value, ...props }) {
  return (
    <label className="block text-sm font-bold">
      {label}
      <input className="focus-ring mt-1 h-10 w-full rounded border border-ink/10 px-3 font-normal" {...props} value={value ?? ''} />
    </label>
  );
}
