'use client';

import { useEffect, useState } from 'react';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminSectionHeader } from '../../../../components/admin/AdminLayout.jsx';
import * as adminService from '../../../../services/adminService.js';
import { useError } from '../../../../components/providers/ErrorProvider';

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { showToast, handleError } = useError();

  useEffect(() => {
    adminService.getSettings().then(setSettings).finally(() => setLoading(false));
  }, []);

  async function save(e) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    setSaving(true);
    try {
      await adminService.updateSettings({
        commission: { ratePercent: Number(form.commissionRate), flatFeeEtb: 0 },
        maintenance: { enabled: form.maintenance === 'on', message: form.maintenanceMessage || '' },
        branding: { marketplaceName: form.marketplaceName, tagline: form.tagline || '' }
      });
      showToast({ type: 'success', message: 'Settings saved.' });
    } catch (err) { handleError(err); } finally { setSaving(false); }
  }

  if (loading) return <PageSkeleton cards={1} />;

  const commission = settings?.commission?.value || {};
  const maintenance = settings?.maintenance?.value || {};
  const branding = settings?.branding?.value || {};

  return (
    <>
      <AdminSectionHeader title="Platform settings" description="Commission rates, maintenance mode, and branding." />
      <AdminCard>
        <form onSubmit={save} className="grid max-w-lg gap-3">
          <label className="block text-sm font-bold">Marketplace name<input name="marketplaceName" defaultValue={branding.marketplaceName ?? 'Mekelle Market'} className="focus-ring mt-1 h-11 w-full rounded border border-ink/10 px-3 font-normal" /></label>
          <label className="block text-sm font-bold">Tagline<input name="tagline" defaultValue={branding.tagline ?? ''} className="focus-ring mt-1 h-11 w-full rounded border border-ink/10 px-3 font-normal" /></label>
          <label className="block text-sm font-bold">Commission rate (%)<input name="commissionRate" type="number" min="0" max="100" defaultValue={commission.ratePercent ?? 10} className="focus-ring mt-1 h-11 w-full rounded border border-ink/10 px-3 font-normal" /></label>
          <label className="flex items-center gap-2 text-sm font-bold"><input name="maintenance" type="checkbox" defaultChecked={Boolean(maintenance.enabled)} className="accent-leaf" /> Maintenance mode</label>
          <label className="block text-sm font-bold">Maintenance message<textarea name="maintenanceMessage" defaultValue={maintenance.message ?? ''} className="focus-ring mt-1 min-h-16 w-full rounded border border-ink/10 px-3 py-2 font-normal" /></label>
          <LoadingButton type="submit" loading={saving} className="focus-ring h-11 w-fit rounded bg-leaf px-4 font-bold text-white">Save settings</LoadingButton>
        </form>
      </AdminCard>
    </>
  );
}
