'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MessageSquare } from 'lucide-react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { SectionHeader } from '../../../../components/dashboard/DashboardLayout.jsx';
import { useError } from '../../../../components/providers/ErrorProvider';
import * as marketplaceService from '../../../../services/marketplaceService.js';

export default function AccountMessagesPage() {
  const { handleError } = useError();
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    marketplaceService.getConversations()
      .then(setConversations)
      .catch((e) => handleError(e, { silent: true }))
      .finally(() => setLoading(false));
  }, [handleError]);

  if (loading) return <PageSkeleton cards={3} />;

  return (
    <>
      <SectionHeader title="Messages" description="Conversations with vendors about your orders." />
      {conversations.length === 0 ? (
        <div className="rounded border border-ink/10 bg-white p-8 text-center shadow-soft">
          <MessageSquare className="mx-auto text-ink/30" size={48} />
          <p className="mt-3 text-ink/60">No conversations yet. Message a vendor from an order detail page.</p>
        </div>
      ) : (
        <div className="divide-y divide-ink/10 rounded border border-ink/10 bg-white shadow-soft">
          {conversations.map((conv) => (
            <Link key={conv.id} href={`/account/messages/${conv.id}`} className="focus-ring block px-4 py-4 hover:bg-mist">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-bold">{conv.business_name}</p>
                  <p className="text-sm text-ink/60">{conv.subject || 'Order conversation'}</p>
                  {conv.last_message && <p className="mt-1 truncate text-sm text-ink/75">{conv.last_message}</p>}
                </div>
                {conv.unread_count > 0 && (
                  <span className="rounded-full bg-leaf px-2 py-0.5 text-xs font-bold text-white">{conv.unread_count}</span>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
