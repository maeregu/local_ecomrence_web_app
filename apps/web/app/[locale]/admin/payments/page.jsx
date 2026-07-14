'use client';

import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminSectionHeader } from '../../../../components/admin/AdminLayout.jsx';
import { useAdminList } from '../../../../hooks/useAdminDashboard.js';
import * as adminService from '../../../../services/adminService.js';
import { formatEtb } from '../../../../lib/format.js';

export default function AdminPaymentsPage() {
  const { items, loading } = useAdminList(() => adminService.getPayments({ limit: 50 }), []);

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <AdminSectionHeader title="Payments" description="Payment methods, statuses, and transaction totals." />
      <AdminCard className="overflow-x-auto">
        <table className="w-full min-w-[800px] text-left text-sm" aria-label="Payments">
          <thead className="bg-mist text-ink/65"><tr><th className="p-3">Order</th><th>Customer</th><th>Vendor</th><th>Method</th><th>Status</th><th>Amount</th></tr></thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.id} className="border-t border-ink/10">
                <td className="p-3 font-bold">{p.order_number}</td>
                <td className="p-3">{p.customer_name}</td>
                <td className="p-3">{p.vendor_name}</td>
                <td className="p-3">{p.payment_method}</td>
                <td className="p-3">{p.payment_status}</td>
                <td className="p-3 font-bold">{formatEtb(p.total_etb)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </AdminCard>
    </>
  );
}
