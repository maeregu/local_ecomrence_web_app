'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BarChart3, CheckCircle2, Loader2, Package, RefreshCw, ShieldAlert, UsersRound, XCircle } from 'lucide-react';
import { API_URL, formatEtb } from '../../lib/api';

export default function AdminPage() {
  const [token, setToken] = useState(() => readStoredToken());
  const [user, setUser] = useState(() => readStoredUser());
  const [analytics, setAnalytics] = useState(null);
  const [vendors, setVendors] = useState([]);
  const [users, setUsers] = useState([]);
  const [products, setProducts] = useState([]);
  const [status, setStatus] = useState(() => readStoredToken() ? 'loading' : 'unauthenticated');
  const [message, setMessage] = useState('');

  const request = useCallback(async function request(path, options = {}) {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token || localStorage.getItem('mekelle_token')}`,
        ...(options.headers || {})
      },
      cache: 'no-store'
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || 'Admin request failed');
    return payload.data;
  }, [token]);

  const loadAdminData = useCallback(async function loadAdminData(savedToken = token) {
    setStatus('loading');
    setMessage('');
    try {
      const headers = { Authorization: `Bearer ${savedToken}` };
      const [nextAnalytics, nextVendors, nextUsers, nextProducts] = await Promise.all([
        fetch(`${API_URL}/api/admin/analytics`, { headers, cache: 'no-store' }).then(readData),
        fetch(`${API_URL}/api/admin/vendors`, { headers, cache: 'no-store' }).then(readData),
        fetch(`${API_URL}/api/admin/users`, { headers, cache: 'no-store' }).then(readData),
        fetch(`${API_URL}/api/admin/products`, { headers, cache: 'no-store' }).then(readData)
      ]);
      setAnalytics(nextAnalytics);
      setVendors(nextVendors);
      setUsers(nextUsers);
      setProducts(nextProducts);
      setStatus('ready');
    } catch (error) {
      setMessage(error.message);
      setStatus(error.message.includes('Insufficient') || error.message.includes('Authentication') ? 'forbidden' : 'error');
    }
  }, [token]);

  useEffect(() => {
    if (!token) return undefined;
    const timer = window.setTimeout(() => loadAdminData(token), 0);
    return () => window.clearTimeout(timer);
  }, [loadAdminData, token]);

  async function updateVendorStatus(id, nextStatus) {
    setMessage('');
    try {
      const updated = await request(`/api/admin/vendors/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus })
      });
      setVendors((current) => current.map((vendor) => vendor.id === id ? { ...vendor, status: updated.status } : vendor));
      setMessage(`Vendor ${nextStatus}.`);
    } catch (error) {
      setMessage(error.message);
    }
  }

  function logout() {
    localStorage.removeItem('mekelle_token');
    localStorage.removeItem('mekelle_user');
    setToken('');
    setUser(null);
    setStatus('unauthenticated');
  }

  const customerCount = useMemo(() => countRole(analytics, 'customer'), [analytics]);
  const vendorCount = useMemo(() => countRole(analytics, 'vendor'), [analytics]);
  const deliveredCount = useMemo(() => countOrders(analytics, 'delivered'), [analytics]);

  if (status === 'loading') {
    return <Shell><StateCard icon={<Loader2 className="animate-spin" />} title="Loading admin data" text="Reading analytics, users, vendors, and products from the secured API." /></Shell>;
  }

  if (status === 'unauthenticated') {
    return (
      <Shell>
        <StateCard icon={<ShieldAlert />} title="Admin login required" text="Sign in with the seeded admin account to load protected dashboard data.">
          <Link href="/auth" className="focus-ring mt-5 inline-flex h-11 items-center rounded bg-leaf px-5 font-bold text-white">Go to login</Link>
        </StateCard>
      </Shell>
    );
  }

  if (status === 'forbidden') {
    return (
      <Shell>
        <StateCard icon={<ShieldAlert />} title="Admin access required" text="The saved token is valid, but it does not belong to an admin user.">
          <button onClick={logout} className="focus-ring mt-5 h-11 rounded bg-ink px-5 font-bold text-white">Log out</button>
        </StateCard>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black">Admin dashboard</h1>
          <p className="text-ink/65">Live data from the authenticated API{user?.name ? ` for ${user.name}` : ''}.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => loadAdminData()} className="focus-ring flex h-11 items-center gap-2 rounded border border-ink/10 bg-white px-4 font-bold"><RefreshCw size={18} /> Refresh</button>
          <button onClick={logout} className="focus-ring h-11 rounded bg-ink px-4 font-bold text-white">Log out</button>
        </div>
      </div>

      {message && <p className="mb-4 rounded bg-saffron/20 p-3 text-sm font-semibold">{message}</p>}

      <section className="grid gap-3 md:grid-cols-4">
        <Metric icon={<BarChart3 />} label="Sales" value={formatEtb(analytics?.totalSalesEtb || 0)} />
        <Metric icon={<UsersRound />} label="Users" value={String(users.length)} detail={`${customerCount} customers, ${vendorCount} vendors`} />
        <Metric icon={<Package />} label="Products" value={String(analytics?.activeProducts || products.length)} />
        <Metric icon={<CheckCircle2 />} label="Delivered" value={String(deliveredCount)} />
      </section>

      <section className="mt-5 rounded border border-ink/10 bg-white shadow-soft">
        <div className="flex items-center justify-between border-b border-ink/10 p-4">
          <h2 className="font-black">Vendor approvals</h2>
          <span className="text-sm font-semibold text-ink/60">{vendors.length} vendors</span>
        </div>
        <div className="divide-y divide-ink/10">
          {vendors.map((vendor) => (
            <div key={vendor.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-bold">{vendor.business_name}</p>
                <p className="text-sm text-ink/60">{vendor.kebele || 'Mekelle'} · {vendor.owner_name} · {vendor.phone}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={vendor.status} />
                {vendor.status !== 'approved' && (
                  <button type="button" onClick={() => updateVendorStatus(vendor.id, 'approved')} className="focus-ring flex h-9 items-center gap-1 rounded bg-leaf px-3 text-sm font-bold text-white"><CheckCircle2 size={16} /> Approve</button>
                )}
                {vendor.status !== 'rejected' && (
                  <button type="button" onClick={() => updateVendorStatus(vendor.id, 'rejected')} className="focus-ring grid h-9 w-9 place-items-center rounded border border-ink/10" title="Reject"><XCircle size={16} /></button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-5 grid gap-5 lg:grid-cols-2">
        <DataTable title="Users" count={users.length} columns={['Name', 'Role', 'Phone']} rows={users.slice(0, 8).map((item) => [item.name, item.role, item.phone])} />
        <DataTable title="Products" count={products.length} columns={['Name', 'Vendor', 'Stock']} rows={products.slice(0, 8).map((item) => [item.name, item.business_name, item.stock])} />
      </section>
    </Shell>
  );
}

function readStoredToken() {
  if (typeof window === 'undefined') return '';
  return localStorage.getItem('mekelle_token') || '';
}

function readStoredUser() {
  if (typeof window === 'undefined') return null;
  return JSON.parse(localStorage.getItem('mekelle_user') || 'null');
}

async function readData(response) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'Admin request failed');
  return payload.data;
}

function countRole(analytics, role) {
  return analytics?.usersByRole?.find((item) => item.role === role)?.count || 0;
}

function countOrders(analytics, status) {
  return analytics?.ordersByStatus?.find((item) => item.status === status)?.count || 0;
}

function Shell({ children }) {
  return <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>;
}

function StateCard({ icon, title, text, children }) {
  return (
    <div className="rounded border border-ink/10 bg-white p-8 text-center shadow-soft">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded bg-saffron/20 text-clay [&>svg]:h-8 [&>svg]:w-8">{icon}</div>
      <h1 className="mt-4 text-3xl font-black">{title}</h1>
      <p className="mx-auto mt-2 max-w-xl text-ink/70">{text}</p>
      {children}
    </div>
  );
}

function Metric({ icon, label, value, detail }) {
  return (
    <div className="rounded border border-ink/10 bg-white p-4 shadow-soft">
      <div className="text-leaf [&>svg]:h-6 [&>svg]:w-6">{icon}</div>
      <p className="mt-3 text-sm text-ink/60">{label}</p>
      <p className="text-2xl font-black">{value}</p>
      {detail && <p className="text-xs font-semibold text-ink/50">{detail}</p>}
    </div>
  );
}

function StatusBadge({ status }) {
  const styles = {
    approved: 'bg-leaf/10 text-leaf',
    rejected: 'bg-clay/10 text-clay',
    pending: 'bg-saffron/25 text-clay'
  };
  return <span className={`rounded px-3 py-1 text-sm font-bold ${styles[status] || styles.pending}`}>{status}</span>;
}

function DataTable({ title, count, columns, rows }) {
  return (
    <div className="overflow-hidden rounded border border-ink/10 bg-white shadow-soft">
      <div className="flex items-center justify-between border-b border-ink/10 p-4">
        <h2 className="font-black">{title}</h2>
        <span className="text-sm font-semibold text-ink/60">{count} total</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-left text-sm">
          <thead className="bg-mist text-ink/65">
            <tr>{columns.map((column) => <th key={column} className="p-3">{column}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.join('-')} className="border-t border-ink/10">
                {row.map((cell) => <td key={cell} className="p-3 font-semibold">{cell}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
