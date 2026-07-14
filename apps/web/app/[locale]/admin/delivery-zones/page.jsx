'use client';

import { useEffect, useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminSectionHeader } from '../../../../components/admin/AdminLayout.jsx';
import * as adminService from '../../../../services/adminService.js';
import { formatEtb } from '../../../../lib/format.js';

export default function AdminDeliveryZonesPage() {
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminService.getDeliveryZones().then(setZones).finally(() => setLoading(false));
  }, []);

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <AdminSectionHeader title="Delivery zones" description="Overview of vendor delivery zones across the marketplace." />
      <AdminCard className="overflow-x-auto">
        <table className="w-full min-w-[800px] text-left text-sm" aria-label="Delivery zones">
          <thead className="bg-mist text-ink/65"><tr><th className="p-3">Vendor</th><th>Zone</th><th>City</th><th>Fee</th><th>Active</th></tr></thead>
          <tbody>
            {zones.map((z) => (
              <tr key={z.id} className="border-t border-ink/10">
                <td className="p-3">{z.business_name}</td>
                <td className="p-3 font-bold">{z.name}</td>
                <td className="p-3">{z.city || '—'}</td>
                <td className="p-3">{formatEtb(z.fee_etb)}</td>
                <td className="p-3">{z.is_active !== false ? 'Yes' : 'No'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </AdminCard>
    </>
  );
}
