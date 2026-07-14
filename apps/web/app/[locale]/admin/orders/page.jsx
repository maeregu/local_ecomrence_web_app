'use client';

import Link from 'next/link';
import { useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminSectionHeader, StatusBadge } from '../../../../components/admin/AdminLayout.jsx';
import { useAdminList } from '../../../../hooks/useAdminDashboard.js';
import * as adminService from '../../../../services/adminService.js';
import { formatEtb } from '../../../../lib/format.js';

export default function AdminOrdersPage() {
  const [status, setStatus] = useState('');
  const { items, loading } = useAdminList(() => adminService.getOrders({ status: status || undefined, limit: 50 }), [status]);

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <AdminSectionHeader title="Orders" description="View and search all marketplace orders." />
      <AdminCard className="mb-4">
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status" className="focus-ring h-11 rounded border border-ink/10 px-3 font-bold">
          <option value="">All statuses</option>
          {['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </AdminCard>
      <AdminCard className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm" aria-label="Orders">
          <thead className="bg-mist text-ink/65"><tr><th className="p-3">Order</th><th>Customer</th><th>Vendor</th><th>Total</th><th>Status</th><th /></tr></thead>
          <tbody>
            {items.map((o) => (
              <tr key={o.id} className="border-t border-ink/10">
                <td className="p-3 font-bold">{o.order_number || o.id.slice(0, 8)}</td>
                <td className="p-3">{o.customer_name}</td>
                <td className="p-3">{o.vendor_name}</td>
                <td className="p-3 font-bold">{formatEtb(o.total_etb)}</td>
                <td className="p-3"><StatusBadge status={o.status} /></td>
                <td className="p-3"><Link href={`/admin/orders/${o.id}`} className="text-sm font-bold text-leaf">View</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </AdminCard>
    </>
  );
}
