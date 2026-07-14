'use client';

import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminSectionHeader } from '../../../../components/admin/AdminLayout.jsx';
import { useAdminList } from '../../../../hooks/useAdminDashboard.js';
import * as adminService from '../../../../services/adminService.js';
import { useError } from '../../../../components/providers/ErrorProvider';

export default function AdminReviewsPage() {
  const { items, loading, setItems } = useAdminList(() => adminService.getReviews({ limit: 50 }), []);
  const { showToast, handleError } = useError();

  async function moderate(id, action) {
    try {
      await adminService.moderateReview(id, action);
      setItems((cur) => cur.filter((r) => action !== 'delete' || r.id !== id));
      showToast({ type: 'success', message: `Review ${action}d.` });
    } catch (e) { handleError(e); }
  }

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <AdminSectionHeader title="Review moderation" description="Moderate abusive reviews and reports." />
      <AdminCard className="space-y-3">
        {items.length === 0 ? <p className="text-sm text-ink/60">No reviews yet.</p> : items.map((r) => (
          <div key={r.id} className="rounded border border-ink/10 p-4">
            <div className="flex flex-wrap justify-between gap-2">
              <div>
                <p className="font-bold">{r.product_name} · {r.rating}/5</p>
                <p className="text-sm text-ink/60">{r.author_name} · {r.vendor_name}</p>
                <p className="mt-2 text-sm">{r.comment}</p>
                {r.is_reported && <span className="mt-1 inline-block rounded bg-clay/10 px-2 py-0.5 text-xs font-bold text-clay">Reported</span>}
              </div>
              <div className="flex gap-1">
                <button type="button" onClick={() => moderate(r.id, 'hide')} className="focus-ring rounded border border-ink/10 px-2 py-1 text-xs font-bold">Hide</button>
                <button type="button" onClick={() => moderate(r.id, 'restore')} className="focus-ring rounded border border-ink/10 px-2 py-1 text-xs font-bold">Restore</button>
                <button type="button" onClick={() => moderate(r.id, 'delete')} className="focus-ring rounded border border-clay/20 px-2 py-1 text-xs font-bold text-clay">Delete</button>
              </div>
            </div>
          </div>
        ))}
      </AdminCard>
    </>
  );
}
