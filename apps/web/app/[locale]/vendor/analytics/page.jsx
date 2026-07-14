'use client';

import { useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { VendorCard, VendorMetric, VendorSectionHeader } from '../../../../components/vendor/VendorLayout.jsx';
import { useAnalytics } from '../../../../hooks/useAnalytics.js';
import { formatEtb } from '../../../../lib/format.js';

const PERIODS = ['today', 'week', 'month', 'quarter', 'year'];

export default function VendorAnalyticsPage() {
  const [period, setPeriod] = useState('month');
  const { data, loading } = useAnalytics({ period });

  if (loading) return <PageSkeleton cards={4} />;

  return (
    <>
      <VendorSectionHeader title="Analytics" description="Revenue, orders, and product performance." />
      <VendorCard className="mb-4">
        <div className="flex flex-wrap gap-2">
          {PERIODS.map((p) => (
            <button key={p} type="button" onClick={() => setPeriod(p)} className={`focus-ring h-9 rounded border px-3 text-sm font-bold capitalize ${period === p ? 'border-leaf bg-leaf/10' : 'border-ink/10'}`}>{p}</button>
          ))}
        </div>
      </VendorCard>
      <section className="mb-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <VendorMetric label="Revenue" value={formatEtb(data?.revenue || 0)} />
        <VendorMetric label="Orders" value={data?.orders || 0} />
        <VendorMetric label="Avg order value" value={formatEtb(data?.avgOrderValue || 0)} />
        <VendorMetric label="Cancellation rate" value={`${data?.cancellationRate || 0}%`} />
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <VendorCard>
          <h2 className="mb-3 font-black">Top products</h2>
          {(data?.topProducts || []).map((item) => (
            <div key={item.name} className="flex justify-between gap-2 border-t border-ink/10 py-2 text-sm first:border-0 first:pt-0">
              <span className="font-bold">{item.name}</span>
              <span>{item.units} sold · {formatEtb(item.revenue)}</span>
            </div>
          ))}
        </VendorCard>
        <VendorCard>
          <h2 className="mb-3 font-black">Category performance</h2>
          {(data?.categoryPerformance || []).map((item) => (
            <div key={item.category} className="flex justify-between gap-2 border-t border-ink/10 py-2 text-sm first:border-0 first:pt-0">
              <span className="font-bold">{item.category || 'Uncategorized'}</span>
              <span>{item.orders} orders · {formatEtb(item.revenue)}</span>
            </div>
          ))}
        </VendorCard>
        <VendorCard className="lg:col-span-2">
          <h2 className="mb-3 font-black">Sales trends</h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {(data?.salesTrends || []).map((day) => (
              <div key={day.day} className="rounded border border-ink/10 p-3 text-sm">
                <p className="font-bold">{new Date(day.day).toLocaleDateString()}</p>
                <p>{day.orders} orders</p>
                <p className="font-black">{formatEtb(day.revenue)}</p>
              </div>
            ))}
          </div>
        </VendorCard>
      </div>
    </>
  );
}
