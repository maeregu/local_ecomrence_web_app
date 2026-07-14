'use client';

import { useState } from 'react';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { AdminCard, AdminSectionHeader } from '../../../../components/admin/AdminLayout.jsx';
import { useAdminList } from '../../../../hooks/useAdminDashboard.js';
import * as adminService from '../../../../services/adminService.js';
import { useError } from '../../../../components/providers/ErrorProvider';

export default function AdminCategoriesPage() {
  const { items, loading, setItems } = useAdminList(() => adminService.getCategories().then((data) => ({ items: data })), []);
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { showToast, handleError } = useError();

  async function create(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      const cat = await adminService.createCategory({ name: name.trim() });
      setItems((cur) => [...cur, cat]);
      setName('');
      showToast({ type: 'success', message: 'Category created.' });
    } catch (err) { handleError(err); } finally { setSubmitting(false); }
  }

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <AdminSectionHeader title="Categories" description="Manage marketplace product categories." />
      <AdminCard className="mb-4">
        <form onSubmit={create} className="flex flex-wrap gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Category name" aria-label="New category name" className="focus-ring h-11 min-w-[200px] flex-1 rounded border border-ink/10 px-3" required />
          <LoadingButton type="submit" loading={submitting} className="focus-ring h-11 rounded bg-leaf px-4 font-bold text-white">Add category</LoadingButton>
        </form>
      </AdminCard>
      <AdminCard className="overflow-x-auto">
        <table className="w-full text-left text-sm" aria-label="Categories">
          <thead className="bg-mist text-ink/65"><tr><th className="p-3">Name</th><th>Slug</th><th>Sort</th><th>Active</th></tr></thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.id} className="border-t border-ink/10">
                <td className="p-3 font-bold">{c.name}</td>
                <td className="p-3">{c.slug}</td>
                <td className="p-3">{c.sort_order ?? 0}</td>
                <td className="p-3">{c.is_active !== false ? 'Yes' : 'No'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </AdminCard>
    </>
  );
}
