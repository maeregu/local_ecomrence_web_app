'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { LoadingButton } from '../../../../../components/ui/LoadingButton.jsx';
import { VendorCard, VendorSectionHeader } from '../../../../../components/vendor/VendorLayout.jsx';
import { useVendorProducts } from '../../../../../hooks/useVendorProducts.js';
import * as vendorService from '../../../../../services/vendorService.js';
import { useError } from '../../../../../components/providers/ErrorProvider';

export default function NewProductPage() {
  const router = useRouter();
  const { create } = useVendorProducts({ enabled: false });
  const { handleError } = useError();
  const [categories, setCategories] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [files, setFiles] = useState([]);

  useEffect(() => {
    vendorService.getCategories().then(setCategories).catch(() => {});
  }, []);

  async function onSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const product = await create({
        name: form.name,
        description: form.description,
        categoryId: form.categoryId,
        priceEtb: Number(form.priceEtb),
        stock: Number(form.stock),
        sku: form.sku || undefined,
        barcode: form.barcode || undefined,
        discountPriceEtb: form.discountPriceEtb ? Number(form.discountPriceEtb) : undefined,
        lowStockThreshold: form.lowStockThreshold ? Number(form.lowStockThreshold) : undefined,
        seoSlug: form.seoSlug || undefined
      }, files);
      router.push(`/vendor/products/${product.id}`);
    } catch (error) {
      handleError(error);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <VendorSectionHeader title="Add product" description="Create a new listing for your store." action={<Link href="/vendor/products" className="focus-ring h-11 rounded border border-ink/10 px-4 font-bold">Back</Link>} />
      <VendorCard>
        <form onSubmit={onSubmit} className="grid gap-3 md:grid-cols-2">
          <Field label="Product name" name="name" required />
          <Field label="SKU" name="sku" />
          <Field label="Barcode" name="barcode" />
          <label className="block text-sm font-bold md:col-span-2">
            Category
            <select name="categoryId" required className="focus-ring mt-1 h-11 w-full rounded border border-ink/10 px-3 font-normal">
              <option value="">Select category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <Field label="Price (ETB)" name="priceEtb" type="number" min="0" step="0.01" required />
          <Field label="Discount price (ETB)" name="discountPriceEtb" type="number" min="0" step="0.01" />
          <Field label="Stock" name="stock" type="number" min="0" required defaultValue="0" />
          <Field label="Low stock threshold" name="lowStockThreshold" type="number" min="0" defaultValue="5" />
          <Field label="SEO slug" name="seoSlug" />
          <label className="block text-sm font-bold md:col-span-2">
            Description
            <textarea name="description" className="focus-ring mt-1 min-h-24 w-full rounded border border-ink/10 px-3 py-2 font-normal" />
          </label>
          <label className="block text-sm font-bold md:col-span-2">
            Images (max 8, JPEG/PNG/WebP)
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 8))} className="focus-ring mt-1 w-full" />
          </label>
          <LoadingButton type="submit" loading={submitting} className="focus-ring h-12 rounded bg-leaf px-4 font-bold text-white md:col-span-2">Create product</LoadingButton>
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
