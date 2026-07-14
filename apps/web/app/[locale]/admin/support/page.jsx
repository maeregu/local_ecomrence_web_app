'use client';

import { useState } from 'react';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminSectionHeader, StatusBadge } from '../../../../components/admin/AdminLayout.jsx';
import { useAdminList } from '../../../../hooks/useAdminDashboard.js';
import * as adminService from '../../../../services/adminService.js';
import { useError } from '../../../../components/providers/ErrorProvider';

export default function AdminSupportPage() {
  const { items, loading, setItems } = useAdminList(() => adminService.getSupportTickets({ limit: 50 }), []);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { showToast, handleError } = useError();

  async function create(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const t = await adminService.createSupportTicket({ subject, description, priority: 'normal' });
      setItems((cur) => [t, ...cur]);
      setSubject('');
      setDescription('');
      showToast({ type: 'success', message: 'Ticket created.' });
    } catch (err) { handleError(err); } finally { setSubmitting(false); }
  }

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <AdminSectionHeader title="Support center" description="Manage support tickets, assignments, and priority." />
      <AdminCard className="mb-4">
        <form onSubmit={create} className="grid gap-2">
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" aria-label="Ticket subject" className="focus-ring h-11 rounded border border-ink/10 px-3" required />
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" aria-label="Ticket description" className="focus-ring min-h-20 rounded border border-ink/10 px-3 py-2" required />
          <LoadingButton type="submit" loading={submitting} className="focus-ring h-11 w-fit rounded bg-leaf px-4 font-bold text-white">Create ticket</LoadingButton>
        </form>
      </AdminCard>
      <AdminCard className="overflow-x-auto">
        <table className="w-full min-w-[700px] text-left text-sm" aria-label="Support tickets">
          <thead className="bg-mist text-ink/65"><tr><th className="p-3">Ticket</th><th>Subject</th><th>Priority</th><th>Status</th></tr></thead>
          <tbody>
            {items.map((t) => (
              <tr key={t.id} className="border-t border-ink/10">
                <td className="p-3 font-bold">{t.ticket_number}</td>
                <td className="p-3">{t.subject}</td>
                <td className="p-3 capitalize">{t.priority}</td>
                <td className="p-3"><StatusBadge status={t.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </AdminCard>
    </>
  );
}
