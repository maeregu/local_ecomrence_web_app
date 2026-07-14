'use client';

import { useEffect, useRef, useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { VendorCard, VendorSectionHeader } from '../../../../components/vendor/VendorLayout.jsx';
import { useNotifications } from '../../../../hooks/useNotifications.js';

const CATEGORIES = [
  { id: undefined, label: 'All' },
  { id: 'orders', label: 'Orders' },
  { id: 'system', label: 'System' },
  { id: 'security', label: 'Security' }
];

export default function VendorNotificationsPage() {
  const [category, setCategory] = useState(undefined);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const sentinelRef = useRef(null);
  const { items, meta, loading, loadingMore, hasMore, loadMore, markRead, markAllRead, archive, remove } = useNotifications({
    category,
    q: search,
    infinite: true
  });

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

  return (
    <>
      <VendorSectionHeader
        title="Notifications"
        description="New orders, low stock, reviews, and system alerts."
        action={<button type="button" onClick={markAllRead} className="focus-ring h-11 rounded border border-ink/10 px-4 font-bold">Mark all read</button>}
      />
      <VendorCard className="mb-4">
        <input
          type="search"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Search notifications"
          className="focus-ring h-11 w-full rounded border border-ink/10 px-3 text-sm"
        />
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
      </VendorCard>
      <div className="space-y-2">
        {items.length === 0 ? (
          <VendorCard><p className="text-sm text-ink/65">No notifications in this view.</p></VendorCard>
        ) : items.map((item) => (
          <VendorCard key={item.id} className={item.is_read ? '' : 'border-leaf/20 bg-leaf/5'}>
            <button type="button" onClick={() => !item.is_read && markRead(item.id)} className="focus-ring w-full text-left">
              <p className="text-xs font-black uppercase text-ink/50">{item.notification_type || item.category}</p>
              <p className="mt-1 font-semibold">{item.title || item.message}</p>
              <p className="mt-2 text-xs text-ink/60">{new Date(item.created_at).toLocaleString()}</p>
            </button>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => archive(item.id)} className="focus-ring rounded border border-ink/10 px-3 py-1 text-xs font-bold">Archive</button>
              <button type="button" onClick={() => remove(item.id)} className="focus-ring rounded border border-ink/10 px-3 py-1 text-xs font-bold">Delete</button>
            </div>
          </VendorCard>
        ))}
      </div>
      <div ref={sentinelRef} className="py-4 text-center text-sm text-ink/50">
        {loadingMore ? 'Loading more…' : hasMore ? 'Scroll for more' : items.length ? 'End of notifications' : null}
      </div>
    </>
  );
}
