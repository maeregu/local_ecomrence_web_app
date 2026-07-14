'use client';

import { useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminSectionHeader, StatusBadge } from '../../../../components/admin/AdminLayout.jsx';
import { useAdminList } from '../../../../hooks/useAdminDashboard.js';
import * as adminService from '../../../../services/adminService.js';
import { useError } from '../../../../components/providers/ErrorProvider';
import { formatEtb } from '../../../../lib/format.js';

export default function AdminProductsPage() {
  const [mod, setMod] = useState('');
  const [selected, setSelected] = useState([]);
  const { items, loading, setItems } = useAdminList(() => adminService.getProducts({ moderationStatus: mod || undefined, limit: 50 }), [mod]);
  const { showToast, handleError } = useError();

  async function moderate(id, action) {
    try {
      await adminService.moderateProduct(id, action);
      setItems((cur) => cur.map((p) => p.id === id ? { ...p, moderation_status: action === 'hide' ? 'hidden' : action === 'reject' ? 'rejected' : 'approved' } : p));
      showToast({ type: 'success', message: `Product ${action}d.` });
    } catch (e) { handleError(e); }
  }

  async function bulk(action) {
    if (!selected.length) return;
    try {
      await adminService.bulkModerateProducts(selected, action);
      showToast({ type: 'success', message: `Bulk ${action} applied.` });
      setSelected([]);
    } catch (e) { handleError(e); }
  }

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <AdminSectionHeader title="Product moderation" description="Approve, hide, feature, and reject marketplace listings." />
      <AdminCard className="mb-4 flex flex-wrap gap-2">
        <select value={mod} onChange={(e) => setMod(e.target.value)} aria-label="Moderation filter" className="focus-ring h-11 rounded border border-ink/10 px-3 font-bold">
          <option value="">All</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="hidden">Hidden</option>
          <option value="rejected">Rejected</option>
        </select>
        <button type="button" disabled={!selected.length} onClick={() => bulk('approve')} className="focus-ring h-11 rounded bg-leaf px-3 font-bold text-white disabled:opacity-50">Bulk approve</button>
        <button type="button" disabled={!selected.length} onClick={() => bulk('hide')} className="focus-ring h-11 rounded border border-ink/10 px-3 font-bold disabled:opacity-50">Bulk hide</button>
      </AdminCard>
      <AdminCard className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm" aria-label="Products">
          <thead className="bg-mist text-ink/65"><tr><th className="p-3 w-8" /><th>Name</th><th>Vendor</th><th>Price</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.id} className="border-t border-ink/10">
                <td className="p-3"><input type="checkbox" checked={selected.includes(p.id)} onChange={(e) => setSelected((s) => e.target.checked ? [...s, p.id] : s.filter((id) => id !== p.id))} aria-label={`Select ${p.name}`} className="accent-leaf" /></td>
                <td className="p-3 font-bold">{p.name}</td>
                <td className="p-3">{p.business_name}</td>
                <td className="p-3">{formatEtb(p.price_etb)}</td>
                <td className="p-3"><StatusBadge status={p.moderation_status || 'approved'} /></td>
                <td className="p-3 flex flex-wrap gap-1">
                  <button type="button" onClick={() => moderate(p.id, 'approve')} className="focus-ring rounded bg-leaf px-2 py-1 text-xs font-bold text-white">Approve</button>
                  <button type="button" onClick={() => moderate(p.id, 'hide')} className="focus-ring rounded border border-ink/10 px-2 py-1 text-xs font-bold">Hide</button>
                  <button type="button" onClick={() => moderate(p.id, 'feature')} className="focus-ring rounded border border-ink/10 px-2 py-1 text-xs font-bold">Feature</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </AdminCard>
    </>
  );
}
