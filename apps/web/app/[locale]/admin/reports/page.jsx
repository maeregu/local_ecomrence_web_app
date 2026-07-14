'use client';

import { useState } from 'react';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { AdminCard, AdminSectionHeader } from '../../../../components/admin/AdminLayout.jsx';
import * as adminService from '../../../../services/adminService.js';
import { useError } from '../../../../components/providers/ErrorProvider';

const REPORT_TYPES = ['sales', 'revenue', 'orders', 'customers', 'vendors', 'products', 'inventory', 'coupons', 'payments'];

export default function AdminReportsPage() {
  const [type, setType] = useState('sales');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const { handleError } = useError();

  async function load() {
    setLoading(true);
    try {
      setReport(await adminService.getReport(type));
    } catch (e) { handleError(e); } finally { setLoading(false); }
  }

  function exportCsv() {
    if (!report?.rows?.length) return;
    const headers = Object.keys(report.rows[0]);
    const csv = [headers.join(','), ...report.rows.map((r) => headers.map((h) => JSON.stringify(r[h] ?? '')).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${type}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <AdminSectionHeader title="Reports" description="Generate and export marketplace reports." />
      <AdminCard className="mb-4 flex flex-wrap gap-2">
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Report type" className="focus-ring h-11 rounded border border-ink/10 px-3 font-bold">
          {REPORT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <LoadingButton loading={loading} onClick={load} className="focus-ring h-11 rounded bg-leaf px-4 font-bold text-white">Generate</LoadingButton>
        {report && <button type="button" onClick={exportCsv} className="focus-ring h-11 rounded border border-ink/10 px-4 font-bold">Export CSV</button>}
      </AdminCard>
      {report && (
        <AdminCard className="overflow-x-auto">
          <pre className="text-xs">{JSON.stringify(report.rows, null, 2)}</pre>
        </AdminCard>
      )}
    </>
  );
}
