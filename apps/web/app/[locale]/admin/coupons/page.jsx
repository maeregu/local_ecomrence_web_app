'use client';

import { useState } from 'react';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminSectionHeader, StatusBadge } from '../../../../components/admin/AdminLayout.jsx';
import { useAdminList } from '../../../../hooks/useAdminDashboard.js';
import * as adminService from '../../../../services/adminService.js';
import { useError } from '../../../../components/providers/ErrorProvider';

export default function AdminCouponsPage() {
  const { items, loading, setItems } = useAdminList(() => adminService.getCoupons().then((data) => ({ items: data })), []);
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { showToast, handleError } = useError();

  async function create(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const c = await adminService.createCoupon({ code, discountType: 'percentage', discountValue: 10, minPurchaseEtb: 100 });
      setItems((cur) => [c, ...cur]);
      setCode('');
      showToast({ type: 'success', message: 'Coupon created.' });
    } catch (err) { handleError(err); } finally { setSubmitting(false); }
  }

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <AdminSectionHeader title="Marketplace coupons" description="Platform-wide discount codes and usage reports." />
      <AdminCard className="mb-4">
        <form onSubmit={create} className="flex flex-wrap gap-2">
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Coupon code" aria-label="Coupon code" className="focus-ring h-11 rounded border border-ink/10 px-3 font-bold uppercase" required />
          <LoadingButton type="submit" loading={submitting} className="focus-ring h-11 rounded bg-leaf px-4 font-bold text-white">Create 10% coupon</LoadingButton>
        </form>
      </AdminCard>
      <AdminCard className="overflow-x-auto">
        <table className="w-full min-w-[600px] text-left text-sm" aria-label="Coupons">
          <thead className="bg-mist text-ink/65"><tr><th className="p-3">Code</th><th>Type</th><th>Value</th><th>Status</th><th>Expires</th></tr></thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.id} className="border-t border-ink/10">
                <td className="p-3 font-bold">{c.code}</td>
                <td className="p-3">{c.discount_type}</td>
                <td className="p-3">{c.discount_value}</td>
                <td className="p-3">{c.is_active ? <StatusBadge status="active" /> : <StatusBadge status="suspended" />}</td>
                <td className="p-3">{c.expires_at ? new Date(c.expires_at).toLocaleDateString() : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </AdminCard>
    </>
  );
}
