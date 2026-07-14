'use client';

import { useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminSectionHeader, StatusBadge } from '../../../../components/admin/AdminLayout.jsx';
import { useAdminList } from '../../../../hooks/useAdminDashboard.js';
import * as adminService from '../../../../services/adminService.js';
import { useError } from '../../../../components/providers/ErrorProvider';

export default function AdminUsersPage() {
  const [role, setRole] = useState('');
  const { items, loading, setItems } = useAdminList(() => adminService.getUsers({ role: role || undefined, limit: 50 }), [role]);
  const { showToast, handleError } = useError();

  async function toggleSuspend(user) {
    try {
      if (user.is_suspended) await adminService.restoreUser(user.id);
      else await adminService.suspendUser(user.id, 'Suspended by admin');
      setItems((cur) => cur.map((u) => u.id === user.id ? { ...u, is_suspended: !user.is_suspended } : u));
      showToast({ type: 'success', message: user.is_suspended ? 'User restored.' : 'User suspended.' });
    } catch (e) { handleError(e); }
  }

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <AdminSectionHeader title="Users" description="Manage marketplace user accounts." />
      <AdminCard className="mb-4">
        <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter by role" className="focus-ring h-11 rounded border border-ink/10 px-3 font-bold">
          <option value="">All roles</option>
          <option value="customer">Customers</option>
          <option value="vendor">Vendors</option>
          <option value="admin">Admins</option>
        </select>
      </AdminCard>
      <AdminCard className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm" aria-label="Users">
          <thead className="bg-mist text-ink/65"><tr><th className="p-3">Name</th><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {items.map((u) => (
              <tr key={u.id} className="border-t border-ink/10">
                <td className="p-3 font-bold">{u.name}</td>
                <td className="p-3">{u.email}</td>
                <td className="p-3 capitalize">{u.role}</td>
                <td className="p-3">{u.is_suspended ? <StatusBadge status="suspended" /> : <StatusBadge status="active" />}</td>
                <td className="p-3">
                  {u.role !== 'admin' && (
                    <button type="button" onClick={() => toggleSuspend(u)} className="focus-ring rounded border border-ink/10 px-2 text-xs font-bold">
                      {u.is_suspended ? 'Restore' : 'Suspend'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </AdminCard>
    </>
  );
}
