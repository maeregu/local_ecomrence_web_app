'use client';

import { useEffect, useState } from 'react';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { AdminCard, AdminSectionHeader } from '../../../../components/admin/AdminLayout.jsx';
import { useNotifications } from '../../../../hooks/useNotifications.js';
import * as adminService from '../../../../services/adminService.js';
import { useError } from '../../../../components/providers/ErrorProvider';

const CATEGORIES = [
  { id: undefined, label: 'All' },
  { id: 'system', label: 'System' },
  { id: 'security', label: 'Security' },
  { id: 'orders', label: 'Orders' }
];

export default function AdminNotificationsPage() {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState('all');
  const [submitting, setSubmitting] = useState(false);
  const [category, setCategory] = useState(undefined);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const { showToast, handleError } = useError();
  const { items, meta, loading, markRead, markAllRead, archive } = useNotifications({
    page: 1,
    limit: 30,
    category,
    q: search
  });

  useEffect(() => {
    const timer = setTimeout(() => setSearch(q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);

  async function broadcast(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const r = await adminService.broadcastNotification({ title, message, audience });
      showToast({ type: 'success', message: `Sent to ${r.recipientCount} users.` });
      setTitle('');
      setMessage('');
    } catch (err) { handleError(err); } finally { setSubmitting(false); }
  }

  return (
    <>
      <AdminSectionHeader title="Notifications" description="Broadcast announcements to vendors, customers, or all users." />
      <AdminCard className="mb-4">
        <form onSubmit={broadcast} className="grid gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" aria-label="Broadcast title" className="focus-ring h-11 rounded border border-ink/10 px-3" required />
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Message" aria-label="Broadcast message" className="focus-ring min-h-20 rounded border border-ink/10 px-3 py-2" required />
          <select value={audience} onChange={(e) => setAudience(e.target.value)} aria-label="Audience" className="focus-ring h-11 rounded border border-ink/10 px-3 font-bold">
            <option value="all">All users</option>
            <option value="vendors">Vendors</option>
            <option value="customers">Customers</option>
            <option value="admins">Admins</option>
          </select>
          <LoadingButton type="submit" loading={submitting} className="focus-ring h-11 w-fit rounded bg-leaf px-4 font-bold text-white">Broadcast</LoadingButton>
        </form>
      </AdminCard>
      <AdminCard>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-black">Your notifications</h2>
          <button type="button" onClick={markAllRead} className="focus-ring h-10 rounded border border-ink/10 px-4 text-sm font-bold">Mark all read</button>
        </div>
        <input
          type="search"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Search notifications"
          className="focus-ring mb-3 h-11 w-full rounded border border-ink/10 px-3 text-sm"
        />
        <div className="mb-3 flex flex-wrap gap-2">
          {CATEGORIES.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => setCategory(item.id)}
              className={`focus-ring h-9 rounded border px-3 text-xs font-bold ${category === item.id ? 'border-leaf bg-leaf/10' : 'border-ink/10'}`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {meta?.unreadCount ? <p className="mb-3 text-sm font-semibold text-leaf">{meta.unreadCount} unread</p> : null}
        {loading ? <p className="text-sm text-ink/60">Loading...</p> : (
          <div className="space-y-2">
            {items.length === 0 ? <p className="text-sm text-ink/65">No notifications in this view.</p> : items.map((n) => (
              <div key={n.id} className={`rounded border p-3 text-sm ${n.is_read ? 'border-ink/10' : 'border-leaf/20 bg-leaf/5'}`}>
                <button type="button" onClick={() => !n.is_read && markRead(n.id)} className="focus-ring w-full text-left">
                  <p className="font-bold">{n.title || n.message}</p>
                  <p className="text-ink/60">{new Date(n.created_at).toLocaleString()}</p>
                </button>
                <button type="button" onClick={() => archive(n.id)} className="focus-ring mt-2 rounded border border-ink/10 px-3 py-1 text-xs font-bold">Archive</button>
              </div>
            ))}
          </div>
        )}
      </AdminCard>
    </>
  );
}
