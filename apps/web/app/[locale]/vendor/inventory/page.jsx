'use client';

import { useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { LoadingButton } from '../../../../components/ui/LoadingButton.jsx';
import { VendorCard, VendorSectionHeader } from '../../../../components/vendor/VendorLayout.jsx';
import { useInventory } from '../../../../hooks/useInventory.js';

export default function VendorInventoryPage() {
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const { items, loading, bulkUpdate } = useInventory({ lowStockOnly });
  const [drafts, setDrafts] = useState({});
  const [saving, setSaving] = useState(false);

  if (loading) return <PageSkeleton cards={0} />;

  async function saveAll() {
    const updates = Object.entries(drafts).map(([productId, stock]) => ({
      productId,
      stock: Number(stock),
      reason: 'Bulk inventory update'
    }));
    if (!updates.length) return;
    setSaving(true);
    try {
      await bulkUpdate(updates);
      setDrafts({});
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <VendorSectionHeader title="Inventory" description="Track stock levels, reserved units, and low-stock alerts." action={<LoadingButton loading={saving} onClick={saveAll} className="focus-ring h-11 rounded bg-leaf px-4 font-bold text-white">Save changes</LoadingButton>} />
      <VendorCard className="mb-4">
        <label className="flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} className="accent-leaf" />
          Show low stock only
        </label>
      </VendorCard>
      <VendorCard className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm" aria-label="Inventory">
          <thead className="bg-mist text-ink/65">
            <tr><th className="p-3">Product</th><th>SKU</th><th>Current</th><th>Reserved</th><th>Available</th><th>Threshold</th><th>Adjust</th></tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className={`border-t border-ink/10 ${item.stock <= item.low_stock_threshold ? 'bg-clay/5' : ''}`}>
                <td className="p-3 font-semibold">{item.name}</td>
                <td className="p-3">{item.sku || '—'}</td>
                <td className="p-3">{item.stock}</td>
                <td className="p-3">{item.reserved_stock}</td>
                <td className="p-3">{item.available_stock}</td>
                <td className="p-3">{item.low_stock_threshold}</td>
                <td className="p-3">
                  <input
                    type="number"
                    min="0"
                    aria-label={`Adjust stock for ${item.name}`}
                    value={drafts[item.id] ?? item.stock ?? ''}
                    onChange={(e) => setDrafts((d) => ({ ...d, [item.id]: e.target.value }))}
                    className="focus-ring h-9 w-24 rounded border border-ink/10 px-2"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </VendorCard>
    </>
  );
}
