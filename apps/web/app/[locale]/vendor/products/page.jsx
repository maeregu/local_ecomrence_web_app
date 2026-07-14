'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Pencil, Plus } from 'lucide-react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { VendorCard, VendorSectionHeader } from '../../../../components/vendor/VendorLayout.jsx';
import { useVendorProducts } from '../../../../hooks/useVendorProducts.js';
import { formatEtb } from '../../../../lib/format.js';

export default function VendorProductsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [includeInactive, setIncludeInactive] = useState(false);
  const { items, loading, remove, restore } = useVendorProducts({ page, q: search, includeInactive });

  if (loading) return <PageSkeleton cards={0} />;

  return (
    <>
      <VendorSectionHeader
        title="Products"
        description="Create, update, and manage your product catalog."
        action={<Link href="/vendor/products/new" className="focus-ring flex h-11 items-center gap-2 rounded bg-leaf px-4 font-bold text-white"><Plus size={18} /> Add product</Link>}
      />

      <VendorCard className="mb-4">
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search by name or SKU"
            aria-label="Search products"
            className="focus-ring h-11 min-w-[200px] flex-1 rounded border border-ink/10 px-3"
          />
          <label className="flex items-center gap-2 text-sm font-bold">
            <input type="checkbox" checked={includeInactive} onChange={(e) => setIncludeInactive(e.target.checked)} className="accent-leaf" />
            Show inactive
          </label>
        </div>
      </VendorCard>

      <VendorCard className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm" aria-label="Product list">
          <thead className="bg-mist text-ink/65">
            <tr><th className="p-3">Name</th><th>SKU</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {items.map((product) => (
              <tr key={product.id} className="border-t border-ink/10">
                <td className="p-3 font-semibold">{product.name}</td>
                <td className="p-3">{product.sku || '—'}</td>
                <td className="p-3 font-semibold">{formatEtb(product.price_etb)}</td>
                <td className="p-3">{product.stock}</td>
                <td className="p-3 capitalize">{product.is_active ? 'active' : 'inactive'}</td>
                <td className="p-3">
                  <div className="flex gap-2">
                    <Link href={`/vendor/products/${product.id}`} className="focus-ring grid h-9 w-9 place-items-center rounded border border-ink/10" title="Edit"><Pencil size={16} /></Link>
                    {product.is_active ? (
                      <button type="button" onClick={() => remove(product.id)} className="focus-ring rounded border border-clay/20 px-2 text-xs font-bold text-clay">Deactivate</button>
                    ) : (
                      <button type="button" onClick={() => restore(product.id)} className="focus-ring rounded border border-ink/10 px-2 text-xs font-bold">Restore</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </VendorCard>

      <div className="mt-4 flex gap-2">
        <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="focus-ring h-10 rounded border border-ink/10 px-4 font-bold disabled:opacity-50">Previous</button>
        <button type="button" onClick={() => setPage((p) => p + 1)} className="focus-ring h-10 rounded border border-ink/10 px-4 font-bold">Next</button>
      </div>
    </>
  );
}
