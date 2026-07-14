'use client';

import { useEffect, useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { VendorCard, VendorSectionHeader } from '../../../../components/vendor/VendorLayout.jsx';
import * as vendorService from '../../../../services/vendorService.js';
import { useError } from '../../../../components/providers/ErrorProvider';

export default function VendorReviewsPage() {
  const { handleError } = useError();
  const [reviews, setReviews] = useState([]);
  const [meta, setMeta] = useState({ averageRating: 0, breakdown: [] });
  const [loading, setLoading] = useState(true);
  const [replyDrafts, setReplyDrafts] = useState({});

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    try {
      const result = await vendorService.getReviews({ sort: 'newest' });
      setReviews(result.items);
      setMeta(result.meta);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  }

  async function submitReply(id) {
    const reply = replyDrafts[id];
    if (!reply) return;
    await vendorService.replyReview(id, reply);
    await load();
  }

  if (loading) return <PageSkeleton cards={2} />;

  return (
    <>
      <VendorSectionHeader title="Reviews" description={`Average rating: ${meta.averageRating}★`} />
      <VendorCard className="mb-4">
        <div className="flex flex-wrap gap-3">
          {meta.breakdown?.map((row) => (
            <span key={row.rating} className="rounded bg-mist px-3 py-1 text-sm font-bold">{row.rating}★: {row.count}</span>
          ))}
        </div>
      </VendorCard>
      <div className="space-y-3">
        {reviews.map((review) => (
          <VendorCard key={review.id}>
            <p className="font-black">{review.product_name} · {review.rating}★</p>
            <p className="mt-1 text-sm text-ink/60">by {review.author_name}</p>
            <p className="mt-2">{review.comment || 'No comment'}</p>
            {review.vendor_reply ? (
              <p className="mt-3 rounded bg-mist p-3 text-sm"><strong>Your reply:</strong> {review.vendor_reply}</p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                <input value={replyDrafts[review.id] || ''} onChange={(e) => setReplyDrafts((d) => ({ ...d, [review.id]: e.target.value }))} placeholder="Write a reply" aria-label="Reply to review" className="focus-ring h-10 min-w-[200px] flex-1 rounded border border-ink/10 px-3" />
                <button type="button" onClick={() => submitReply(review.id)} className="focus-ring h-10 rounded bg-leaf px-4 font-bold text-white">Reply</button>
                <button type="button" onClick={() => vendorService.reportReview(review.id)} className="focus-ring h-10 rounded border border-ink/10 px-4 font-bold">Report</button>
              </div>
            )}
          </VendorCard>
        ))}
      </div>
    </>
  );
}
