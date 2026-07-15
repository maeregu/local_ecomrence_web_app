'use client';

import { useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { VendorCard, VendorSectionHeader } from '../../../../components/vendor/VendorLayout.jsx';
import { useCoupons } from '../../../../hooks/useCoupons.js';
import { formatEtb } from '../../../../lib/format.js';

export default function VendorCouponsPage() {
  const { coupons, loading, create, update } = useCoupons();
  const [form, setForm] = useState({ code: '', discountType: 'percentage', discountValue: 10, minPurchaseEtb: 0 });
  const [saving, setSaving] = useState(false);

  if (loading) return <PageSkeleton cards={2} />;

  async function onSubmit(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await create(form);
      setForm({ code: '', discountType: 'percentage', discountValue: 10, minPurchaseEtb: 0 });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <VendorSectionHeader title="Coupons" description="Create and manage discount codes for your store." />
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <VendorCard className="space-y-3">
          {coupons.map((coupon) => (
            <div key={coupon.id} className="rounded border border-ink/10 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-black">{coupon.code}</p>
                  <p className="text-sm text-ink/70">{coupon.discount_type === 'percentage' ? `${coupon.discount_value}% off` : `${formatEtb(coupon.discount_value)} off`} · Used {coupon.usage_count}{coupon.usage_limit ? `/${coupon.usage_limit}` : ''}</p>
                </div>
                <button type="button" onClick={() => update(coupon.id, { isActive: !coupon.is_active })} className="focus-ring rounded border border-ink/10 px-3 py-1 text-xs font-bold">{coupon.is_active ? 'Disable' : 'Enable'}</button>
              </div>
            </div>
          ))}
        </VendorCard>
        <VendorCard>
          <h2 className="mb-3 font-black">Create coupon</h2>
          <form onSubmit={onSubmit} className="grid gap-2">
            <Input label="Code" value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} required />
            <label className="block text-sm font-bold">Type<select value={form.discountType} onChange={(e) => setForm((f) => ({ ...f, discountType: e.target.value }))} className="focus-ring mt-1 h-10 w-full rounded border border-ink/10 px-3"><option value="percentage">Percentage</option><option value="fixed">Fixed amount</option></select></label>
            <Input label="Discount value" type="number" min="0" value={form.discountValue} onChange={(e) => setForm((f) => ({ ...f, discountValue: Number(e.target.value) }))} required />
            <Input label="Minimum purchase (ETB)" type="number" min="0" value={form.minPurchaseEtb} onChange={(e) => setForm((f) => ({ ...f, minPurchaseEtb: Number(e.target.value) }))} />
            <LoadingButton type="submit" loading={saving} className="focus-ring mt-2 h-11 rounded bg-leaf px-4 font-bold text-white">Create</LoadingButton>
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
      <input
        className="focus-ring mt-1 h-10 w-full rounded border border-ink/10 px-3 font-normal"
        {...props}
        value={value ?? ''}
      />
    </label>
  );
}
