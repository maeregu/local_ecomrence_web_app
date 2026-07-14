'use client';

import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminSectionHeader } from '../../../../components/admin/AdminLayout.jsx';
import { useAdminList } from '../../../../hooks/useAdminDashboard.js';
import * as adminService from '../../../../services/adminService.js';

export default function AdminInventoryPage() {
  const { items, loading } = useAdminList(() => adminService.getInventory({ lowStockOnly: true, limit: 100 }), []);

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <AdminSectionHeader title="Inventory" description="Platform-wide stock levels and low-stock alerts." />
      <AdminCard className="overflow-x-auto">
        <table className="w-full min-w-[800px] text-left text-sm" aria-label="Inventory">
          <thead className="bg-mist text-ink/65"><tr><th className="p-3">Product</th><th>Vendor</th><th>Stock</th><th>Reserved</th><th>Available</th><th>Threshold</th></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="border-t border-ink/10">
                <td className="p-3 font-bold">{i.name}</td>
                <td className="p-3">{i.business_name}</td>
                <td className="p-3">{i.stock}</td>
                <td className="p-3">{i.reserved_stock}</td>
                <td className="p-3">{i.available_stock}</td>
                <td className="p-3">{i.low_stock_threshold}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </AdminCard>
    </>
  );
}
