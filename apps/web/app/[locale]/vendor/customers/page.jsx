'use client';

import { useEffect, useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { VendorCard, VendorSectionHeader } from '../../../../components/vendor/VendorLayout.jsx';
import * as vendorService from '../../../../services/vendorService.js';
import { formatEtb } from '../../../../lib/format.js';
import { useError } from '../../../../components/providers/ErrorProvider';

export default function VendorCustomersPage() {
  const { handleError } = useError();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    vendorService.getCustomers().then(setCustomers).catch(handleError).finally(() => setLoading(false));
  }, [handleError]);

  if (loading) return <PageSkeleton cards={2} />;

  return (
    <>
      <VendorSectionHeader title="Customers" description="Recent and top buyers for fulfillment context only." />
      <VendorCard className="overflow-x-auto">
        <table className="w-full min-w-[600px] text-left text-sm" aria-label="Customers">
          <thead className="bg-mist text-ink/65">
            <tr><th className="p-3">Customer</th><th>Orders</th><th>Total spent</th><th>Last order</th><th>Note</th></tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.customerId} className="border-t border-ink/10">
                <td className="p-3 font-semibold">{c.customerName}</td>
                <td className="p-3">{c.orderCount}</td>
                <td className="p-3 font-semibold">{formatEtb(c.totalSpent)}</td>
                <td className="p-3">{c.lastOrderAt ? new Date(c.lastOrderAt).toLocaleDateString() : '—'}</td>
                <td className="p-3 text-ink/60">{c.vendorNote || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </VendorCard>
    </>
  );
}
