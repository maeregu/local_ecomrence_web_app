'use client';

import { useState } from 'react';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminSectionHeader, StatusBadge } from '../../../../components/admin/AdminLayout.jsx';
import { useAdminList } from '../../../../hooks/useAdminDashboard.js';
import * as adminService from '../../../../services/adminService.js';
import { useError } from '../../../../components/providers/ErrorProvider';

export default function AdminDisputesPage() {
  const { items, loading, setItems } = useAdminList(() => adminService.getDisputes({ limit: 50 }), []);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { showToast, handleError } = useError();

  async function create(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const d = await adminService.createDispute({ type: 'customer', subject, description });
      setItems((cur) => [d, ...cur]);
      setSubject('');
      setDescription('');
      showToast({ type: 'success', message: 'Dispute opened.' });
    } catch (err) { handleError(err); } finally { setSubmitting(false); }
  }

  async function resolve(id) {
    try {
      await adminService.resolveDispute(id, { resolution: 'Resolved by admin', comment: 'Closed via admin panel' });
      setItems((cur) => cur.map((d) => d.id === id ? { ...d, status: 'resolved' } : d));
      showToast({ type: 'success', message: 'Dispute resolved.' });
    } catch (e) { handleError(e); }
  }

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <AdminSectionHeader title="Dispute resolution" description="Customer disputes, refund requests, and evidence." />
      <AdminCard className="mb-4">
        <form onSubmit={create} className="grid gap-2">
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Dispute subject" aria-label="Dispute subject" className="focus-ring h-11 rounded border border-ink/10 px-3" required />
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" aria-label="Dispute description" className="focus-ring min-h-20 rounded border border-ink/10 px-3 py-2" required />
          <LoadingButton type="submit" loading={submitting} className="focus-ring h-11 w-fit rounded bg-leaf px-4 font-bold text-white">Open dispute</LoadingButton>
        </form>
      </AdminCard>
      <AdminCard className="overflow-x-auto">
        <table className="w-full min-w-[800px] text-left text-sm" aria-label="Disputes">
          <thead className="bg-mist text-ink/65"><tr><th className="p-3">Case</th><th>Subject</th><th>Type</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {items.map((d) => (
              <tr key={d.id} className="border-t border-ink/10">
                <td className="p-3 font-bold">{d.dispute_number}</td>
                <td className="p-3">{d.subject}</td>
                <td className="p-3 capitalize">{d.type}</td>
                <td className="p-3"><StatusBadge status={d.status} /></td>
                <td className="p-3">
                  {d.status !== 'resolved' && <button type="button" onClick={() => resolve(d.id)} className="focus-ring rounded bg-leaf px-2 py-1 text-xs font-bold text-white">Resolve</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </AdminCard>
    </>
  );
}
