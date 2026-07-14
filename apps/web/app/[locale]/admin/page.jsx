'use client';

import Link from 'next/link';
import { Activity, AlertTriangle, BarChart3, Package, Store, Users, WalletCards } from 'lucide-react';
import { PageSkeleton } from '../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminMetric, AdminSectionHeader, StatusBadge } from '../../../components/admin/AdminLayout.jsx';
import { useAdminDashboard } from '../../../hooks/useAdminDashboard.js';
import { formatEtb } from '../../../lib/format.js';

export default function AdminOverviewPage() {
  const { data, loading } = useAdminDashboard();

  if (loading && !data) return <PageSkeleton cards={4} />;

  const rev = data?.revenue || {};
  const health = data?.platformHealth || {};

  return (
    <>
      <AdminSectionHeader title="Admin dashboard" description="Marketplace overview and platform health." />

      <section className="mb-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <AdminMetric icon={<WalletCards />} label="Today's revenue" value={formatEtb(rev.today || 0)} />
        <AdminMetric icon={<WalletCards />} label="Weekly revenue" value={formatEtb(rev.weekly || 0)} />
        <AdminMetric icon={<WalletCards />} label="Monthly revenue" value={formatEtb(rev.monthly || 0)} />
        <AdminMetric icon={<Package />} label="Orders today" value={data?.ordersToday ?? 0} />
      </section>

      <section className="mb-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <AdminMetric icon={<Store />} label="Pending vendor approvals" value={data?.pendingVendorApprovals ?? 0} />
        <AdminMetric icon={<Store />} label="Active vendors" value={data?.activeVendors ?? 0} />
        <AdminMetric icon={<Users />} label="Customers" value={data?.customers ?? 0} />
        <AdminMetric icon={<Package />} label="Products" value={data?.products ?? 0} />
      </section>

      <section className="mb-6 grid gap-3 md:grid-cols-3">
        <AdminMetric icon={<AlertTriangle />} label="Low stock alerts" value={data?.lowStockAlerts ?? 0} />
        <AdminMetric icon={<BarChart3 />} label="Pending disputes" value={data?.pendingDisputes ?? 0} />
        <AdminMetric icon={<Activity />} label="Open support tickets" value={data?.openSupportTickets ?? 0} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <AdminCard>
          <h2 className="mb-3 font-black">Platform health</h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span>Database</span><StatusBadge status={health.database?.status === 'healthy' ? 'approved' : 'rejected'} /></div>
            <div className="flex justify-between"><span>API</span><StatusBadge status={health.api?.status === 'healthy' ? 'approved' : 'rejected'} /></div>
            <div className="flex justify-between"><span>DB latency</span><span className="font-bold">{health.database?.latencyMs ?? '—'} ms</span></div>
            <div className="flex justify-between"><span>Pending orders</span><span className="font-bold">{health.metrics?.pendingOrders ?? 0}</span></div>
          </div>
          <Link href="/admin/health" className="mt-3 inline-block text-sm font-bold text-leaf">Full health dashboard</Link>
        </AdminCard>

        <AdminCard>
          <h2 className="mb-3 font-black">Recent activity</h2>
          <div className="space-y-2">
            {(data?.recentActivity || []).length === 0 ? (
              <p className="text-sm text-ink/60">No admin actions recorded yet.</p>
            ) : data.recentActivity.map((item) => (
              <div key={item.id} className="rounded border border-ink/10 p-3 text-sm">
                <p className="font-bold">{item.action}</p>
                <p className="text-ink/60">{item.admin_name} · {item.resource_type} · {new Date(item.created_at).toLocaleString()}</p>
              </div>
            ))}
          </div>
          <Link href="/admin/audit-logs" className="mt-3 inline-block text-sm font-bold text-leaf">Audit logs</Link>
        </AdminCard>
      </div>
    </>
  );
}
