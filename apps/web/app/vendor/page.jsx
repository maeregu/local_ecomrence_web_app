'use client';

import { useState } from 'react';
import { Bike, PackagePlus, Pencil, WalletCards, X } from 'lucide-react';

const initialProducts = [
  { name: 'Tecno Spark charger', category: 'Electronics', price: '480 ETB', stock: 35 },
  { name: 'Bluetooth speaker', category: 'Electronics', price: '1,850 ETB', stock: 12 },
  { name: 'USB-C cable', category: 'Electronics', price: '220 ETB', stock: 60 }
];

export default function VendorPage() {
  const [products, setProducts] = useState(initialProducts);
  const [editing, setEditing] = useState(null);
  const lowStock = products.filter((product) => product.stock <= 15).length;

  function saveProduct(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const nextProduct = {
      name: form.name,
      category: form.category,
      price: `${Number(form.price).toLocaleString()} ETB`,
      stock: Number(form.stock)
    };
    setProducts((current) => {
      if (editing?.index >= 0) {
        return current.map((product, index) => index === editing.index ? nextProduct : product);
      }
      return [nextProduct, ...current];
    });
    setEditing(null);
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black">Vendor panel</h1>
          <p className="text-ink/65">Manage listings, delivery zones, stock, and incoming orders.</p>
        </div>
        <button type="button" onClick={() => setEditing({})} className="focus-ring flex h-11 items-center gap-2 rounded bg-leaf px-4 font-bold text-white"><PackagePlus size={18} /> Add product</button>
      </div>
      <section className="grid gap-3 md:grid-cols-3">
        <Metric icon={<WalletCards />} label="Pending payout" value="12,450 ETB" />
        <Metric icon={<Bike />} label="Delivery zones" value="3 active" />
        <Metric icon={<PackagePlus />} label="Low stock" value={`${lowStock} items`} />
      </section>
      {editing && (
        <form onSubmit={saveProduct} className="mt-5 grid gap-3 rounded border border-ink/10 bg-white p-4 shadow-soft md:grid-cols-[1fr_180px_140px_120px_auto]">
          <input name="name" required defaultValue={editing.name || ''} placeholder="Product name" className="focus-ring h-11 rounded border border-ink/10 px-3" />
          <input name="category" required defaultValue={editing.category || 'Electronics'} placeholder="Category" className="focus-ring h-11 rounded border border-ink/10 px-3" />
          <input name="price" required type="number" min="0" defaultValue={editing.price?.replace(/[^0-9]/g, '') || ''} placeholder="ETB" className="focus-ring h-11 rounded border border-ink/10 px-3" />
          <input name="stock" required type="number" min="0" defaultValue={editing.stock || ''} placeholder="Stock" className="focus-ring h-11 rounded border border-ink/10 px-3" />
          <div className="flex gap-2">
            <button className="focus-ring h-11 rounded bg-leaf px-4 font-bold text-white">Save</button>
            <button type="button" title="Cancel" onClick={() => setEditing(null)} className="focus-ring grid h-11 w-11 place-items-center rounded border border-ink/10"><X size={18} /></button>
          </div>
        </form>
      )}
      <section className="mt-5 overflow-hidden rounded border border-ink/10 bg-white shadow-soft">
        <div className="border-b border-ink/10 p-4 font-black">Products</div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-mist text-ink/65">
              <tr><th className="p-3">Name</th><th>Category</th><th>Price</th><th>Stock</th><th>Action</th></tr>
            </thead>
            <tbody>
              {products.map((product, index) => (
                <tr key={product.name} className="border-t border-ink/10">
                  <td className="p-3 font-semibold">{product.name}</td>
                  <td className="p-3 font-semibold">{product.category}</td>
                  <td className="p-3 font-semibold">{product.price}</td>
                  <td className="p-3 font-semibold">{product.stock}</td>
                  <td><button type="button" title="Edit product" onClick={() => setEditing({ ...product, index })} className="focus-ring grid h-9 w-9 place-items-center rounded border border-ink/10"><Pencil size={16} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

function Metric({ icon, label, value }) {
  return <div className="rounded border border-ink/10 bg-white p-4 shadow-soft"><div className="text-leaf [&>svg]:h-6 [&>svg]:w-6">{icon}</div><p className="mt-3 text-sm text-ink/60">{label}</p><p className="text-2xl font-black">{value}</p></div>;
}
