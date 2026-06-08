import { Search } from 'lucide-react';
import { api } from '../../lib/api';
import { ProductCard } from '../../components/product-card';

export const metadata = { title: 'Products | Mekelle Market' };

export default async function ProductsPage({ searchParams }) {
  const params = await searchParams;
  const query = new URLSearchParams(
    Object.entries(params || {}).flatMap(([key, value]) => {
      if (Array.isArray(value)) return value.map((item) => [key, item]);
      return value ? [[key, value]] : [];
    })
  ).toString();
  const [products, categories] = await Promise.all([
    api(`/api/products?${query}`).catch(() => []),
    api('/api/products/categories').catch(() => [])
  ]);

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <form className="mb-5 grid gap-3 rounded border border-ink/10 bg-white p-3 shadow-soft md:grid-cols-[1.5fr_1fr_1fr_1fr_auto]">
        <label className="flex items-center gap-2 rounded border border-ink/10 px-3">
          <Search size={18} />
          <input name="q" defaultValue={params?.q || ''} placeholder="Search products" className="h-11 w-full outline-none" />
        </label>
        <select name="category" defaultValue={params?.category || ''} className="focus-ring h-11 rounded border border-ink/10 px-3">
          <option value="">All categories</option>
          {categories.map((category) => <option key={category.id} value={category.slug}>{category.name}</option>)}
        </select>
        <input name="maxPrice" defaultValue={params?.maxPrice || ''} placeholder="Max ETB" className="focus-ring h-11 rounded border border-ink/10 px-3" />
        <input name="location" defaultValue={params?.location || 'Mekelle'} placeholder="Location" className="focus-ring h-11 rounded border border-ink/10 px-3" />
        <button className="focus-ring h-11 rounded bg-ink px-5 font-bold text-white">Filter</button>
      </form>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-black">Products</h1>
        <p className="text-sm text-ink/60">{products.length} results</p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {products.map((product) => <ProductCard key={product.id} product={product} />)}
      </div>
    </main>
  );
}
