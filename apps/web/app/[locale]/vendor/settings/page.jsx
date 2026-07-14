'use client';

import { useEffect, useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { VendorCard, VendorSectionHeader } from '../../../../components/vendor/VendorLayout.jsx';
import * as vendorService from '../../../../services/vendorService.js';
import { useError } from '../../../../components/providers/ErrorProvider';

export default function VendorSettingsPage() {
  const { handleError, showToast } = useError();
  const [store, setStore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    vendorService.getStore().then(setStore).catch(handleError).finally(() => setLoading(false));
  }, [handleError]);

  if (loading || !store) return <PageSkeleton cards={1} />;

  async function onSubmit(event) {
    event.preventDefault();
    setSaving(true);
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const updated = await vendorService.updateStore({
        businessName: form.businessName,
        description: form.description,
        kebele: form.kebele,
        address: form.address,
        businessPhone: form.businessPhone,
        businessEmail: form.businessEmail,
        registrationNumber: form.registrationNumber
      });
      setStore(updated);
      showToast({ type: 'success', message: 'Store settings saved.' });
    } catch (error) {
      handleError(error);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <VendorSectionHeader title="Store settings" description="Manage your store profile and business information." />
      <VendorCard>
        <p className="mb-4 text-sm font-semibold capitalize">Status: <span className="text-leaf">{store.status}</span></p>
        <form onSubmit={onSubmit} className="grid gap-3 md:grid-cols-2">
          <Field label="Store name" name="businessName" defaultValue={store.business_name ?? ''} required />
          <Field label="Business phone" name="businessPhone" defaultValue={store.business_phone ?? ''} />
          <Field label="Business email" name="businessEmail" type="email" defaultValue={store.business_email ?? ''} />
          <Field label="Registration number" name="registrationNumber" defaultValue={store.registration_number ?? ''} />
          <Field label="Kebele" name="kebele" defaultValue={store.kebele ?? ''} />
          <Field label="Address" name="address" defaultValue={store.address ?? ''} />
          <label className="block text-sm font-bold md:col-span-2">
            Description
            <textarea name="description" defaultValue={store.description ?? ''} className="focus-ring mt-1 min-h-24 w-full rounded border border-ink/10 px-3 py-2 font-normal" />
          </label>
          <LoadingButton type="submit" loading={saving} className="focus-ring h-12 rounded bg-leaf px-4 font-bold text-white md:col-span-2">Save settings</LoadingButton>
        </form>
      </VendorCard>
    </>
  );
}

function Field({ label, ...props }) {
  return <label className="block text-sm font-bold">{label}<input className="focus-ring mt-1 h-11 w-full rounded border border-ink/10 px-3 font-normal" {...props} /></label>;
}
