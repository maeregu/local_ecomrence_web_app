'use client';

import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminSectionHeader } from '../../../../components/admin/AdminLayout.jsx';
import { useAdminList } from '../../../../hooks/useAdminDashboard.js';
import * as adminService from '../../../../services/adminService.js';

export default function AdminAuditLogsPage() {
  const { items, loading } = useAdminList(() => adminService.getAuditLogs({ limit: 100 }), []);

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <AdminSectionHeader title="Audit logs" description="Immutable record of all admin actions." />
      <AdminCard className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm" aria-label="Audit logs">
          <thead className="bg-mist text-ink/65"><tr><th className="p-3">When</th><th>Admin</th><th>Action</th><th>Resource</th><th>Reason</th></tr></thead>
          <tbody>
            {items.map((log) => (
              <tr key={log.id} className="border-t border-ink/10">
                <td className="p-3 whitespace-nowrap">{new Date(log.created_at).toLocaleString()}</td>
                <td className="p-3">{log.admin_name}</td>
                <td className="p-3 font-bold">{log.action}</td>
                <td className="p-3">{log.resource_type}{log.resource_id ? ` · ${String(log.resource_id).slice(0, 8)}` : ''}</td>
                <td className="p-3 text-ink/60">{log.reason || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </AdminCard>
    </>
  );
}
