import Link from 'next/link';
import { Search } from 'lucide-react';
import { getProductsServer, getCategoriesServer } from '../../../services/productService.js';
import { ProductCard } from '../../../components/product-card';

export const metadata = { title: 'Products | Mekelle Market' };

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'best_selling', label: 'Best selling' },
  { value: 'highest_rated', label: 'Highest rated' },
  { value: 'lowest_price', label: 'Lowest price' },
  { value: 'highest_price', label: 'Highest price' },
  { value: 'most_reviewed', label: 'Most reviewed' }
];

export default async function ProductsPage({ searchParams }) {
  const params = await searchParams;
  const query = new URLSearchParams(
    Object.entries(params || {}).flatMap(([key, value]) => {
      if (Array.isArray(value)) return value.map((item) => [key, item]);
      return value ? [[key, value]] : [];
    })
  ).toString();
  const [result, categories] = await Promise.all([
    getProductsServer(query).catch(() => ({ items: [], meta: {} })),
    getCategoriesServer().catch(() => [])
  ]);
  const products = result.items;
  const meta = result.meta || {};
  const page = Number(params?.page || 1);

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <form className="mb-5 grid gap-3 rounded border border-ink/10 bg-white p-3 shadow-soft md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
        <label className="flex items-center gap-2 rounded border border-ink/10 px-3 lg:col-span-2">
          <Search size={18} aria-hidden="true" />
          <input name="q" defaultValue={params?.q || ''} placeholder="Search products" aria-label="Search products" className="focus-ring h-11 w-full outline-none" />
        </label>
        <select name="category" defaultValue={params?.category || ''} aria-label="Category" className="focus-ring h-11 rounded border border-ink/10 px-3">
          <option value="">All categories</option>
          {categories.map((category) => <option key={category.id} value={category.slug}>{category.name}</option>)}
        </select>
        <input name="minPrice" type="number" min="0" defaultValue={params?.minPrice || ''} placeholder="Min ETB" aria-label="Minimum price" className="focus-ring h-11 rounded border border-ink/10 px-3" />
        <input name="maxPrice" type="number" min="0" defaultValue={params?.maxPrice || ''} placeholder="Max ETB" aria-label="Maximum price" className="focus-ring h-11 rounded border border-ink/10 px-3" />
        <input name="location" defaultValue={params?.location || 'Mekelle'} placeholder="Location" aria-label="Location" className="focus-ring h-11 rounded border border-ink/10 px-3" />
        <select name="minRating" defaultValue={params?.minRating || ''} aria-label="Minimum rating" className="focus-ring h-11 rounded border border-ink/10 px-3">
          <option value="">Any rating</option>
          {[4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}+ stars</option>)}
        </select>
        <select name="sort" defaultValue={params?.sort || 'newest'} aria-label="Sort by" className="focus-ring h-11 rounded border border-ink/10 px-3">
          {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" name="inStock" value="true" defaultChecked={params?.inStock === 'true'} className="accent-leaf" />
          In stock only
        </label>
        <button type="submit" className="focus-ring h-11 rounded bg-ink px-5 font-bold text-white">Filter</button>
      </form>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-black">Products</h1>
        <p className="text-sm text-ink/60">{meta.total ?? products.length} results{meta.sort ? ` · sorted by ${meta.sort.replace('_', ' ')}` : ''}</p>
      </div>
      {products.length === 0 ? (
        <p className="rounded border border-ink/10 bg-white p-8 text-center text-ink/60 shadow-soft">No products match your filters.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {products.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
      )}
      <nav className="mt-6 flex justify-center gap-2" aria-label="Pagination">
        {page > 1 && (
          <Link href={`/products?${new URLSearchParams({ ...params, page: String(page - 1) }).toString()}`} className="focus-ring rounded border border-ink/10 px-4 py-2 font-bold">Previous</Link>
        )}
        {meta.total > page * (meta.limit || 24) && (
          <Link href={`/products?${new URLSearchParams({ ...params, page: String(page + 1) }).toString()}`} className="focus-ring rounded border border-ink/10 px-4 py-2 font-bold">Next</Link>
        )}
      </nav>
    </main>
  );
}
