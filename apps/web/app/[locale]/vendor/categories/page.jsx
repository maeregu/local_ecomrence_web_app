'use client';

import { useEffect, useState } from 'react';
import { PageSkeleton } from '../../../../components/ui/PageSkeleton.jsx';
import { VendorCard, VendorSectionHeader } from '../../../../components/vendor/VendorLayout.jsx';
import * as vendorService from '../../../../services/vendorService.js';
import { useError } from '../../../../components/providers/ErrorProvider';

export default function VendorCategoriesPage() {
  const { handleError } = useError();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    vendorService.getCategories().then(setCategories).catch(handleError).finally(() => setLoading(false));
  }, [handleError]);

  if (loading) return <PageSkeleton cards={1} />;

  return (
    <>
      <VendorSectionHeader title="Categories" description="Marketplace categories for product classification." />
      <VendorCard>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => (
            <li key={category.id} className="rounded border border-ink/10 p-3 font-bold">{category.name}</li>
          ))}
        </ul>
      </VendorCard>
    </>
  );
}
