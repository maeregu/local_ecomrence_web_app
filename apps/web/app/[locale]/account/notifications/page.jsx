'use client';

import { useEffect, useRef, useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { DashboardCard, SectionHeader } from '../../../../components/dashboard/DashboardLayout.jsx';
import { useNotifications } from '../../../../hooks/useNotifications.js';

const CATEGORIES = [
  { id: undefined, label: 'All' },
  { id: 'orders', label: 'Orders' },
  { id: 'security', label: 'Security' },
  { id: 'promotions', label: 'Promotions' },
  { id: 'wishlist', label: 'Wishlist' },
  { id: 'messages', label: 'Messages' },
  { id: 'system', label: 'System' }
];

export default function AccountNotificationsPage() {
  const [category, setCategory] = useState(undefined);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const sentinelRef = useRef(null);
  const {
    items,
    meta,
    loading,
    loadingMore,
    hasMore,
    loadMore,
    markRead,
    markAllRead,
    archive,
    remove
  } = useNotifications({ category, q: search, archived: showArchived, infinite: true });

  useEffect(() => {
    const timer = setTimeout(() => setSearch(q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) loadMore();
    }, { rootMargin: '120px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [loadMore, items.length]);

  if (loading && !items.length) return <PageSkeleton cards={2} />;

  const grouped = items.reduce((acc, item) => {
    const key = item.category || 'system';
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <>
      <SectionHeader
        title="Notifications"
        description="Stay updated on orders, security, and promotions."
        action={(
          <button type="button" onClick={markAllRead} className="focus-ring h-11 rounded border border-ink/10 px-4 font-bold">
            Mark all read
          </button>
        )}
      />

      <DashboardCard className="mb-4">
        <div className="grid gap-3 md:grid-cols-[1fr_auto]">
          <input
            type="search"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search notifications"
            className="focus-ring h-11 rounded border border-ink/10 px-3 text-sm"
          />
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />
            Show archived
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {CATEGORIES.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => setCategory(item.id)}
              className={`focus-ring h-10 rounded border px-4 text-sm font-bold ${category === item.id ? 'border-leaf bg-leaf/10' : 'border-ink/10'}`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {meta?.unreadCount ? <p className="mt-3 text-sm font-semibold text-leaf">{meta.unreadCount} unread</p> : null}
      </DashboardCard>

      <div className="space-y-4">
        {items.length === 0 ? (
          <DashboardCard><p className="text-sm text-ink/65">No notifications in this view.</p></DashboardCard>
        ) : Object.entries(grouped).map(([group, groupItems]) => (
          <section key={group}>
            <h2 className="mb-2 text-xs font-black uppercase tracking-wide text-ink/50">{group}</h2>
            <div className="space-y-2">
              {groupItems.map((item) => (
                <div
                  key={item.id}
                  className={`rounded border p-4 shadow-soft ${item.is_read ? 'border-ink/10 bg-white' : 'border-leaf/20 bg-leaf/5'}`}
                >
                  <button
                    type="button"
                    onClick={() => !item.is_read && markRead(item.id)}
                    className="focus-ring w-full text-left"
                  >
                    <p className="font-semibold">{item.title || item.message}</p>
                    {item.title ? <p className="mt-1 text-sm text-ink/70">{item.message}</p> : null}
                    <p className="mt-2 text-xs text-ink/60">{new Date(item.created_at).toLocaleString()}</p>
                  </button>
                  <div className="mt-3 flex gap-2">
                    {!item.is_archived ? (
                      <button type="button" onClick={() => archive(item.id)} className="focus-ring rounded border border-ink/10 px-3 py-1 text-xs font-bold">Archive</button>
                    ) : null}
                    <button type="button" onClick={() => remove(item.id)} className="focus-ring rounded border border-ink/10 px-3 py-1 text-xs font-bold">Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div ref={sentinelRef} className="py-4 text-center text-sm text-ink/50">
        {loadingMore ? 'Loading more…' : hasMore ? 'Scroll for more' : items.length ? 'End of notifications' : null}
      </div>
    </>
  );
}
