'use client';

import { useEffect, useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminMetric, AdminSectionHeader } from '../../../../components/admin/AdminLayout.jsx';
import * as adminService from '../../../../services/adminService.js';
import { formatEtb } from '../../../../lib/format.js';

export default function AdminAnalyticsPage() {
  const [period, setPeriod] = useState('month');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    adminService.getAnalytics({ period }).then(setData).finally(() => setLoading(false));
  }, [period]);

  if (loading && !data) return <PageSkeleton cards={4} />;

  return (
    <>
      <AdminSectionHeader title="Analytics" description="Marketplace KPIs and growth metrics." />
      <AdminCard className="mb-4">
        <select value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Date period" className="focus-ring h-11 rounded border border-ink/10 px-3 font-bold">
          {['today', 'week', 'month', 'quarter', 'year'].map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </AdminCard>
      <section className="mb-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <AdminMetric label="GMV" value={formatEtb(data?.gmv || 0)} />
        <AdminMetric label="Orders" value={data?.orders ?? 0} />
        <AdminMetric label="AOV" value={formatEtb(data?.aov || 0)} />
        <AdminMetric label="Cancellation rate" value={`${data?.cancellationRate ?? 0}%`} />
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <AdminCard>
          <h2 className="mb-3 font-black">Top vendors</h2>
          {(data?.topVendors || []).map((v) => (
            <div key={v.business_name} className="flex justify-between border-t border-ink/10 py-2 text-sm">
              <span className="font-bold">{v.business_name}</span>
              <span>{formatEtb(v.revenue)} · {v.orders} orders</span>
            </div>
          ))}
        </AdminCard>
        <AdminCard>
          <h2 className="mb-3 font-black">Top categories</h2>
          {(data?.topCategories || []).map((c) => (
            <div key={c.category} className="flex justify-between border-t border-ink/10 py-2 text-sm">
              <span className="font-bold">{c.category || 'Uncategorized'}</span>
              <span>{formatEtb(c.revenue)}</span>
            </div>
          ))}
        </AdminCard>
      </div>
    </>
  );
}
