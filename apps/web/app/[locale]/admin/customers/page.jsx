'use client';

import { useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminSectionHeader, StatusBadge } from '../../../../components/admin/AdminLayout.jsx';
import { useAdminList } from '../../../../hooks/useAdminDashboard.js';
import * as adminService from '../../../../services/adminService.js';
import { formatEtb } from '../../../../lib/format.js';

export default function AdminCustomersPage() {
  const [q, setQ] = useState('');
  const { items, loading } = useAdminList(() => adminService.getCustomers({ q: q || undefined, limit: 50 }), [q]);

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <AdminSectionHeader title="Customers" description="Search customers, view order history and spending." />
      <AdminCard className="mb-4">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or email" aria-label="Search customers" className="focus-ring h-11 w-full max-w-md rounded border border-ink/10 px-3" />
      </AdminCard>
      <AdminCard className="overflow-x-auto">
        <table className="w-full min-w-[800px] text-left text-sm" aria-label="Customers">
          <thead className="bg-mist text-ink/65"><tr><th className="p-3">Name</th><th>Orders</th><th>Total spent</th><th>Last order</th><th>Status</th></tr></thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.id} className="border-t border-ink/10">
                <td className="p-3 font-bold">{c.name}<br /><span className="font-normal text-ink/60">{c.email}</span></td>
                <td className="p-3">{c.order_count}</td>
                <td className="p-3 font-bold">{formatEtb(c.total_spent)}</td>
                <td className="p-3">{c.last_order_at ? new Date(c.last_order_at).toLocaleDateString() : '—'}</td>
                <td className="p-3">{c.is_suspended ? <StatusBadge status="suspended" /> : <StatusBadge status="active" />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </AdminCard>
    </>
  );
}
