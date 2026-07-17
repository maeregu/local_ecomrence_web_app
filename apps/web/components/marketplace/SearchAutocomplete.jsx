'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import * as marketplaceService from '../../services/marketplaceService.js';
import { formatEtb } from '../../lib/format.js';

const RECENT_KEY = 'mm_recent_searches';

export function SearchAutocomplete() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null);
  const [recent, setRecent] = useState([]);
  const ref = useRef(null);

  useEffect(() => {
    try { setRecent(JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')); } catch { setRecent([]); }
  }, []);

  useEffect(() => {
    if (q.length < 2) { setData(null); return; }
    const t = setTimeout(() => {
      marketplaceService.searchAutocomplete(q).then(setData).catch(() => setData(null));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    function onClick(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  function go(term) {
    const next = [term, ...recent.filter((r) => r !== term)].slice(0, 8);
    setRecent(next);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    setOpen(false);
    router.push(`/products?q=${encodeURIComponent(term)}`);
  }

  return (
    <div ref={ref} className="relative hidden flex-1 sm:block">
      <form
        action="/products"
        onSubmit={(e) => { e.preventDefault(); if (q.trim()) go(q.trim()); }}
        className="flex items-center rounded border border-ink/15 bg-mist px-3"
        role="search"
      >
        <Search size={18} className="text-ink/55" aria-hidden="true" />
        <input
          name="q"
          value={q ?? ''}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder="Search teff, chargers, clothes..."
          aria-label="Search products"
          aria-expanded={open}
          aria-controls="search-suggestions"
          autoComplete="off"
          className="focus-ring h-10 flex-1 bg-transparent px-2 outline-none"
        />
      </form>
      {open && (
        <div id="search-suggestions" role="listbox" className="absolute left-0 right-0 top-full z-40 mt-1 max-h-80 overflow-y-auto rounded border border-ink/10 bg-white shadow-soft">
          {data?.products?.length > 0 && (
            <div className="border-b border-ink/10 p-2">
              <p className="px-2 text-xs font-black uppercase text-ink/50">Products</p>
              {data.products.map((p) => (
                <Link key={p.id} href={`/products/${p.slug}`} onClick={() => setOpen(false)} className="focus-ring block rounded px-2 py-2 text-sm hover:bg-mist">
                  <span className="font-bold">{p.name}</span> · {formatEtb(p.price_etb)}
                </Link>
              ))}
            </div>
          )}
          {(recent.length > 0 || data?.suggestions?.length > 0) && (
            <div className="p-2">
              {recent.length > 0 && <p className="px-2 text-xs font-black uppercase text-ink/50">Recent</p>}
              {recent.map((term) => (
                <button key={term} type="button" onClick={() => go(term)} className="focus-ring block w-full rounded px-2 py-2 text-left text-sm hover:bg-mist">{term}</button>
              ))}
              {data?.suggestions?.map((term) => (
                <button key={term} type="button" onClick={() => go(term)} className="focus-ring block w-full rounded px-2 py-2 text-left text-sm text-leaf hover:bg-mist">Trending: {term}</button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
