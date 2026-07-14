'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { LoadingButton } from '../../../../../components/ui/LoadingButton.jsx';
import { PageSkeleton } from '../../../../../components/ui/PageSkeleton.jsx';
import { useAuth } from '../../../../../context/AuthContext.jsx';
import { useError } from '../../../../../components/providers/ErrorProvider';
import * as marketplaceService from '../../../../../services/marketplaceService.js';

export default function ConversationPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { handleError, showToast } = useError();
  const [messages, setMessages] = useState([]);
  const [conversation, setConversation] = useState(null);
  const [body, setBody] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  async function load() {
    try {
      const result = await marketplaceService.getConversationMessages(id);
      setMessages(result.messages);
      setConversation(result.conversation);
    } catch (e) { handleError(e); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function send(e) {
    e.preventDefault();
    if (!body.trim()) return;
    setSending(true);
    try {
      await marketplaceService.sendMessage(id, body.trim(), attachment);
      setBody('');
      setAttachment(null);
      await load();
    } catch (err) { handleError(err); }
    finally { setSending(false); }
  }

  async function reportMessage(messageId) {
    try {
      await marketplaceService.flagMessage(messageId, 'Inappropriate content');
      showToast({ type: 'success', message: 'Message reported.' });
    } catch (e) { handleError(e); }
  }

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <div className="mb-4">
        <Link href="/account/messages" className="text-sm font-bold text-leaf">← Back to inbox</Link>
        <h1 className="mt-2 text-2xl font-black">{conversation?.subject || 'Conversation'}</h1>
      </div>
      <div className="flex h-[60vh] flex-col rounded border border-ink/10 bg-white shadow-soft">
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.map((m) => {
            const mine = m.sender_id === user?.id;
            return (
              <div key={m.id} className={`max-w-[80%] rounded p-3 text-sm ${mine ? 'ml-auto bg-leaf/10' : 'bg-mist'}`}>
                <p className="text-xs font-bold text-ink/50">{m.sender_name}{m.read_at && mine ? ' · Read' : ''}</p>
                <p className="mt-1">{m.body}</p>
                {m.attachment_url && (
                  <a href={m.attachment_url} target="_blank" rel="noreferrer" className="mt-2 block text-xs font-bold text-leaf">View attachment</a>
                )}
                {!mine && (
                  <button type="button" onClick={() => reportMessage(m.id)} className="mt-2 text-xs font-bold text-ink/40 hover:text-clay">Report</button>
                )}
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
        <form onSubmit={send} className="border-t border-ink/10 p-3">
          <div className="flex gap-2">
            <input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Type a message..." aria-label="Message" className="focus-ring h-10 min-w-0 flex-1 rounded border border-ink/10 px-3" />
            <input type="file" accept="image/*" onChange={(e) => setAttachment(e.target.files?.[0] || null)} aria-label="Attach image" className="text-xs" />
            <LoadingButton type="submit" loading={sending} className="focus-ring h-10 rounded bg-leaf px-4 font-bold text-white">Send</LoadingButton>
          </div>
        </form>
      </div>
    </>
  );
}
