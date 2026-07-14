'use client';

import { useEffect, useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminMetric, AdminSectionHeader, StatusBadge } from '../../../../components/admin/AdminLayout.jsx';
import * as adminService from '../../../../services/adminService.js';

export default function AdminHealthPage() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminService.getPlatformHealth().then(setHealth).finally(() => setLoading(false));
  }, []);

  if (loading) return <PageSkeleton cards={4} />;

  return (
    <>
      <AdminSectionHeader title="Platform health" description="Database, API, storage, and performance metrics." />
      <section className="mb-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <AdminMetric label="Database" value={health?.database?.status || '—'} detail={`${health?.database?.latencyMs ?? 0} ms latency`} />
        <AdminMetric label="API uptime" value={`${Math.floor(health?.api?.uptime || 0)}s`} />
        <AdminMetric label="Pending orders" value={health?.metrics?.pendingOrders ?? 0} />
        <AdminMetric label="Error rate (1h)" value={health?.metrics?.errorRate ?? 0} />
      </section>
      <AdminCard>
        <h2 className="mb-3 font-black">Service status</h2>
        <div className="grid gap-2 text-sm md:grid-cols-2">
          <div className="flex justify-between rounded border border-ink/10 p-3"><span>Database</span><StatusBadge status={health?.database?.status === 'healthy' ? 'approved' : 'rejected'} /></div>
          <div className="flex justify-between rounded border border-ink/10 p-3"><span>API</span><StatusBadge status={health?.api?.status === 'healthy' ? 'approved' : 'rejected'} /></div>
          <div className="flex justify-between rounded border border-ink/10 p-3"><span>Background jobs</span><span className="font-bold">{health?.backgroundJobs?.status || 'idle'}</span></div>
          <div className="flex justify-between rounded border border-ink/10 p-3"><span>Queue depth</span><span className="font-bold">{health?.backgroundJobs?.queueDepth ?? 0}</span></div>
        </div>
      </AdminCard>
    </>
  );
}
