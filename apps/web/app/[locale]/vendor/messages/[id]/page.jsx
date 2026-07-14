'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { VendorGuard } from '../../../../../components/guards/VendorGuard.jsx';
import { VendorLayout } from '../../../../../components/vendor/VendorLayout.jsx';
import { LoadingButton } from '../../../../../components/ui/LoadingButton.jsx';
import { PageSkeleton } from '../../../../../components/ui/PageSkeleton.jsx';
import { useAuth } from '../../../../../context/AuthContext.jsx';
import { useError } from '../../../../../components/providers/ErrorProvider';
import * as marketplaceService from '../../../../../services/marketplaceService.js';

export default function VendorConversationPage() {
  return (
    <VendorGuard>
      <VendorLayout>
        <VendorThread />
      </VendorLayout>
    </VendorGuard>
  );
}

function VendorThread() {
  const { id } = useParams();
  const { user } = useAuth();
  const { handleError } = useError();
  const [messages, setMessages] = useState([]);
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  async function load() {
    try {
      const result = await marketplaceService.getConversationMessages(id);
      setMessages(result.messages);
    } catch (e) { handleError(e); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [id]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  async function send(e) {
    e.preventDefault();
    if (!body.trim()) return;
    setSending(true);
    try {
      await marketplaceService.sendMessage(id, body.trim());
      setBody('');
      await load();
    } catch (err) { handleError(err); }
    finally { setSending(false); }
  }

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <Link href="/vendor/messages" className="text-sm font-bold text-leaf">← Back to inbox</Link>
      <div className="mt-4 flex h-[60vh] flex-col rounded border border-ink/10 bg-white shadow-soft">
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.map((m) => {
            const mine = m.sender_id === user?.id;
            return (
              <div key={m.id} className={`max-w-[80%] rounded p-3 text-sm ${mine ? 'ml-auto bg-leaf/10' : 'bg-mist'}`}>
                <p className="text-xs font-bold text-ink/50">{m.sender_name}{m.read_at && mine ? ' · Read' : ''}</p>
                <p className="mt-1">{m.body}</p>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
        <form onSubmit={send} className="border-t border-ink/10 p-3">
          <div className="flex gap-2">
            <input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Reply to customer..." aria-label="Message" className="focus-ring h-10 min-w-0 flex-1 rounded border border-ink/10 px-3" />
            <LoadingButton type="submit" loading={sending} className="focus-ring h-10 rounded bg-leaf px-4 font-bold text-white">Send</LoadingButton>
          </div>
        </form>
      </div>
    </>
  );
}
