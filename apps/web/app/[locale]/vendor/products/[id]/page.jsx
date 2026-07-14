'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { LoadingButton } from '../../../../../components/ui/LoadingButton.jsx';
import { PageSkeleton } from '../../../../../components/ui/PageSkeleton.jsx';
import { VendorCard, VendorSectionHeader } from '../../../../../components/vendor/VendorLayout.jsx';
import * as vendorService from '../../../../../services/vendorService.js';
import { useError } from '../../../../../components/providers/ErrorProvider';
import { formatEtb } from '../../../../../lib/format.js';

export default function VendorProductDetailPage({ params }) {
  const { id } = use(params);
  const { handleError, showToast } = useError();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    vendorService.getProduct(id).then(setProduct).catch(handleError).finally(() => setLoading(false));
  }, [id, handleError]);

  if (loading) return <PageSkeleton cards={1} />;
  if (!product) return null;

  async function onSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const updated = await vendorService.updateProduct(id, {
        name: form.name,
        description: form.description,
        priceEtb: Number(form.priceEtb),
        stock: Number(form.stock),
        sku: form.sku || undefined,
        isActive: form.isActive === 'on'
      });
      setProduct(updated);
      showToast({ type: 'success', message: 'Product updated.' });
    } catch (error) {
      handleError(error);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <VendorSectionHeader title={product.name} description={`SKU: ${product.sku || '—'} · ${formatEtb(product.price_etb)}`} action={<Link href="/vendor/products" className="focus-ring h-11 rounded border border-ink/10 px-4 font-bold">Back</Link>} />
      <VendorCard>
        <form onSubmit={onSubmit} className="grid gap-3 md:grid-cols-2">
          <Field label="Product name" name="name" defaultValue={product.name} required />
          <Field label="SKU" name="sku" defaultValue={product.sku || ''} />
          <Field label="Price (ETB)" name="priceEtb" type="number" defaultValue={product.price_etb} required />
          <Field label="Stock" name="stock" type="number" defaultValue={product.stock} required />
          <label className="flex items-center gap-2 text-sm font-bold md:col-span-2">
            <input type="checkbox" name="isActive" defaultChecked={product.is_active} className="accent-leaf" /> Active listing
          </label>
          <label className="block text-sm font-bold md:col-span-2">
            Description
            <textarea name="description" defaultValue={product.description || ''} className="focus-ring mt-1 min-h-24 w-full rounded border border-ink/10 px-3 py-2 font-normal" />
          </label>
          <LoadingButton type="submit" loading={submitting} className="focus-ring h-12 rounded bg-leaf px-4 font-bold text-white md:col-span-2">Save changes</LoadingButton>
        </form>
      </VendorCard>
    </>
  );
}

function Field({ label, ...props }) {
  return (
    <label className="block text-sm font-bold">
      {label}
      <input className="focus-ring mt-1 h-11 w-full rounded border border-ink/10 px-3 font-normal" {...props} />
    </label>
  );
}
