'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { BadgeCheck, Flag, Star, ThumbsUp } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { LoadingButton } from '../ui/LoadingButton.jsx';
import { useError } from '../providers/ErrorProvider';
import * as reviewService from '../../services/reviewService.js';
import * as marketplaceService from '../../services/marketplaceService.js';

export function ProductReviews({ productId }) {
  const { user } = useAuth();
  const { handleError, showToast } = useError();
  const [reviews, setReviews] = useState([]);
  const [meta, setMeta] = useState({});
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [mediaFiles, setMediaFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const result = await reviewService.getReviews(productId);
      setReviews(result.items);
      setMeta(result.meta);
    } catch (e) { handleError(e, { silent: true }); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [productId]);

  async function submit(e) {
    e.preventDefault();
    if (!user || user.role !== 'customer') return;
    setSubmitting(true);
    try {
      let mediaUrls = [];
      if (mediaFiles.length) {
        const uploaded = await marketplaceService.uploadReviewMedia(mediaFiles);
        mediaUrls = uploaded.map((m) => m.url);
      }
      await reviewService.createReview(productId, { rating, comment, mediaUrls });
      showToast({ type: 'success', message: 'Review submitted.' });
      setComment('');
      setMediaFiles([]);
      await load();
      marketplaceService.trackEvent('review_submitted', { productId });
    } catch (err) { handleError(err); }
    finally { setSubmitting(false); }
  }

  async function helpful(id) {
    try {
      await reviewService.voteHelpful(id);
      await load();
    } catch (e) { handleError(e); }
  }

  async function report(id) {
    const reason = window.prompt('Why are you reporting this review?') || 'Inappropriate content';
    try {
      await reviewService.reportReview(id, reason);
      showToast({ type: 'success', message: 'Review reported for moderation.' });
    } catch (e) { handleError(e); }
  }

  return (
    <section className="mt-8 rounded border border-ink/10 bg-white p-4 shadow-soft sm:p-6" aria-label="Product reviews">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black">Reviews</h2>
          <p className="text-sm text-ink/60">{meta.averageRating ?? 0} average · {reviews.length} shown</p>
        </div>
        {meta.breakdown?.length > 0 && (
          <div className="flex gap-2 text-xs">
            {meta.breakdown.map((b) => (
              <span key={b.rating} className="rounded bg-mist px-2 py-1 font-bold">{b.rating}★ ({b.count})</span>
            ))}
          </div>
        )}
      </div>

      {user?.role === 'customer' && (
        <form onSubmit={submit} className="mb-6 grid gap-2 rounded border border-ink/10 bg-mist p-4">
          <label className="text-sm font-bold">
            Rating
            <select value={rating} onChange={(e) => setRating(Number(e.target.value))} aria-label="Rating" className="focus-ring mt-1 h-10 w-full rounded border border-ink/10 px-2">
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}
            </select>
          </label>
          <label className="text-sm font-bold">
            Comment
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} className="focus-ring mt-1 min-h-20 w-full rounded border border-ink/10 px-3 py-2 font-normal" />
          </label>
          <label className="text-sm font-bold">
            Photos / videos (max 5)
            <input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" multiple onChange={(e) => setMediaFiles([...e.target.files])} className="mt-1 block w-full text-sm" />
          </label>
          <LoadingButton type="submit" loading={submitting} className="focus-ring h-10 w-fit rounded bg-leaf px-4 font-bold text-white">Submit review</LoadingButton>
        </form>
      )}

      {loading ? <p className="text-sm text-ink/60">Loading reviews...</p> : (
        <div className="space-y-3">
          {reviews.length === 0 ? <p className="text-sm text-ink/60">No reviews yet. Be the first!</p> : reviews.map((r) => (
            <article key={r.id} className="rounded border border-ink/10 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">{r.author}</span>
                <span className="flex items-center gap-1 text-sm"><Star size={14} className="fill-saffron text-saffron" /> {r.rating}</span>
                {r.is_verified_purchase && <span className="flex items-center gap-1 rounded bg-leaf/10 px-2 py-0.5 text-xs font-bold text-leaf"><BadgeCheck size={12} /> Verified purchase</span>}
              </div>
              {r.comment && <p className="mt-2 text-sm text-ink/80">{r.comment}</p>}
              {Array.isArray(r.media) && r.media.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {r.media.map((m) => (
                    m.media_type === 'video'
                      ? <video key={m.id} src={m.media_url} controls className="h-24 w-32 rounded object-cover" />
                      : <div key={m.id} className="relative h-24 w-24 overflow-hidden rounded"><Image src={m.media_url} alt="" fill className="object-cover" sizes="96px" /></div>
                  ))}
                </div>
              )}
              {r.vendor_reply && <p className="mt-2 rounded bg-mist p-2 text-sm"><strong>Vendor:</strong> {r.vendor_reply}</p>}
              <div className="mt-2 flex gap-3">
                <button type="button" onClick={() => helpful(r.id)} className="focus-ring flex items-center gap-1 text-xs font-bold text-ink/60"><ThumbsUp size={14} /> Helpful ({r.helpful_count || 0})</button>
                {user && <button type="button" onClick={() => report(r.id)} className="focus-ring flex items-center gap-1 text-xs font-bold text-ink/60"><Flag size={14} /> Report</button>}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
