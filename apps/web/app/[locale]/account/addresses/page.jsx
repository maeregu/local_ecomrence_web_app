'use client';

import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { DashboardCard, SectionHeader } from '../../../../components/dashboard/DashboardLayout.jsx';
import { useAddresses } from '../../../../hooks/useAddresses.js';

const EMPTY_FORM = {
  label: 'Home',
  recipientName: '',
  phone: '',
  region: 'Tigray',
  city: 'Mekelle',
  subCity: '',
  kebele: '',
  street: '',
  landmark: '',
  postalCode: '',
  deliveryInstructions: ''
};

export default function AccountAddressesPage() {
  const { addresses, loading, addAddress, updateAddress, removeAddress, makeDefault } = useAddresses();
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  if (loading) return <PageSkeleton cards={2} />;

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    try {
      if (editingId) await updateAddress(editingId, form);
      else await addAddress(form);
      setForm(EMPTY_FORM);
      setEditingId(null);
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(address) {
    setEditingId(address.id);
    setForm({
      label: address.label ?? 'Home',
      recipientName: address.recipient_name ?? '',
      phone: address.phone ?? '',
      region: address.region ?? 'Tigray',
      city: address.city ?? 'Mekelle',
      subCity: address.sub_city ?? '',
      kebele: address.kebele ?? '',
      street: address.street ?? '',
      landmark: address.landmark ?? '',
      postalCode: address.postal_code ?? '',
      deliveryInstructions: address.delivery_instructions ?? ''
    });
  }

  return (
    <>
      <SectionHeader title="Saved addresses" description="Store delivery locations for faster checkout." />
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="space-y-3">
          {addresses.length === 0 ? (
            <DashboardCard className="text-center">
              <MapPin className="mx-auto text-ink/40" size={40} aria-hidden="true" />
              <p className="mt-2 text-sm text-ink/65">No saved addresses yet.</p>
            </DashboardCard>
          ) : addresses.map((address) => (
            <DashboardCard key={address.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-black">{address.label} {address.is_default ? <span className="text-sm text-leaf">(Default)</span> : null}</p>
                  <p className="mt-1 text-sm text-ink/70">{address.recipient_name} · {address.phone}</p>
                  <p className="mt-1 text-sm text-ink/70">{address.street}, {address.kebele}, {address.city}</p>
                  {address.delivery_instructions ? <p className="mt-2 text-sm text-ink/60">{address.delivery_instructions}</p> : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {!address.is_default ? (
                    <button type="button" onClick={() => makeDefault(address.id)} className="focus-ring rounded border border-ink/10 px-3 py-2 text-xs font-bold">Make default</button>
                  ) : null}
                  <button type="button" onClick={() => startEdit(address)} className="focus-ring rounded border border-ink/10 px-3 py-2 text-xs font-bold">Edit</button>
                  <button type="button" onClick={() => removeAddress(address.id)} className="focus-ring rounded border border-clay/20 px-3 py-2 text-xs font-bold text-clay">Delete</button>
                </div>
              </div>
            </DashboardCard>
          ))}
        </div>

        <DashboardCard>
          <h2 className="mb-3 font-black">{editingId ? 'Edit address' : 'Add address'}</h2>
          <form onSubmit={handleSubmit} className="grid gap-2">
            <Input label="Label" value={form.label} onChange={(event) => setForm((current) => ({ ...current, label: event.target.value }))} required />
            <Input label="Recipient name" value={form.recipientName} onChange={(event) => setForm((current) => ({ ...current, recipientName: event.target.value }))} required />
            <Input label="Phone" value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} required />
            <Input label="Region" value={form.region} onChange={(event) => setForm((current) => ({ ...current, region: event.target.value }))} required />
            <Input label="City" value={form.city} onChange={(event) => setForm((current) => ({ ...current, city: event.target.value }))} required />
            <Input label="Sub-city" value={form.subCity} onChange={(event) => setForm((current) => ({ ...current, subCity: event.target.value }))} />
            <Input label="Kebele" value={form.kebele} onChange={(event) => setForm((current) => ({ ...current, kebele: event.target.value }))} required />
            <Input label="Street" value={form.street} onChange={(event) => setForm((current) => ({ ...current, street: event.target.value }))} required />
            <Input label="Landmark" value={form.landmark} onChange={(event) => setForm((current) => ({ ...current, landmark: event.target.value }))} />
            <Input label="Postal code (optional)" value={form.postalCode} onChange={(event) => setForm((current) => ({ ...current, postalCode: event.target.value }))} />
            <label className="block text-sm font-bold">
              Delivery instructions
              <textarea value={form.deliveryInstructions ?? ''} onChange={(event) => setForm((current) => ({ ...current, deliveryInstructions: event.target.value }))} className="focus-ring mt-1 min-h-20 w-full rounded border border-ink/10 px-3 py-2 font-normal" />
            </label>
            <LoadingButton type="submit" loading={submitting} className="focus-ring mt-2 h-11 rounded bg-leaf px-4 font-bold text-white">
              {editingId ? 'Update address' : 'Save address'}
            </LoadingButton>
          </form>
        </DashboardCard>
      </div>
    </>
  );
}

function Input({ label, value, ...props }) {
  return (
    <label className="block text-sm font-bold">
      {label}
      <input className="focus-ring mt-1 h-10 w-full rounded border border-ink/10 px-3 font-normal" value={value ?? ''} {...props} />
    </label>
  );
}
