'use client';

import { useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminSectionHeader, StatusBadge } from '../../../../components/admin/AdminLayout.jsx';
import { useAdminList } from '../../../../hooks/useAdminDashboard.js';
import * as adminService from '../../../../services/adminService.js';
import { useError } from '../../../../components/providers/ErrorProvider';

export default function AdminVendorsPage() {
  const [status, setStatus] = useState('');
  const { items, loading, setItems } = useAdminList(() => adminService.getVendors({ status: status || undefined, limit: 50 }), [status]);
  const { showToast, handleError } = useError();

  async function setVendorStatus(id, next) {
    try {
      const updated = await adminService.updateVendorStatus(id, next, { reason: `Admin ${next}` });
      setItems((cur) => cur.map((v) => v.id === id ? { ...v, status: updated.status } : v));
      showToast({ type: 'success', message: `Vendor ${next}.` });
    } catch (e) { handleError(e); }
  }

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <AdminSectionHeader title="Vendors" description="Approve, reject, suspend, and reactivate marketplace vendors." />
      <AdminCard className="mb-4">
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status" className="focus-ring h-11 rounded border border-ink/10 px-3 font-bold">
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="suspended">Suspended</option>
        </select>
      </AdminCard>
      <AdminCard className="overflow-x-auto">
        <table className="w-full min-w-[800px] text-left text-sm" aria-label="Vendors">
          <thead className="bg-mist text-ink/65"><tr><th className="p-3">Store</th><th>Owner</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {items.map((v) => (
              <tr key={v.id} className="border-t border-ink/10">
                <td className="p-3 font-bold">{v.business_name}</td>
                <td className="p-3">{v.owner_name}<br /><span className="text-ink/60">{v.phone}</span></td>
                <td className="p-3"><StatusBadge status={v.status} /></td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-1">
                    {v.status !== 'approved' && <button type="button" onClick={() => setVendorStatus(v.id, 'approved')} className="focus-ring flex h-8 items-center gap-1 rounded bg-leaf px-2 text-xs font-bold text-white"><CheckCircle2 size={14} /> Approve</button>}
                    {v.status !== 'rejected' && <button type="button" onClick={() => setVendorStatus(v.id, 'rejected')} className="focus-ring grid h-8 w-8 place-items-center rounded border border-ink/10" title="Reject"><XCircle size={14} /></button>}
                    {v.status === 'approved' && <button type="button" onClick={() => setVendorStatus(v.id, 'suspended')} className="focus-ring rounded border border-clay/20 px-2 text-xs font-bold text-clay">Suspend</button>}
                    {v.status === 'suspended' && <button type="button" onClick={() => setVendorStatus(v.id, 'approved')} className="focus-ring rounded bg-leaf px-2 text-xs font-bold text-white">Reactivate</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </AdminCard>
    </>
  );
}
