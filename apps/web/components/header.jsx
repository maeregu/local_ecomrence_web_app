'use client';

import Link from 'next/link';
import { useState } from 'react';
import { BarChart3, Heart, Languages, PackagePlus, Search, ShoppingCart, Store, UserRound } from 'lucide-react';
import { useCart } from './cart-provider';

export function Header() {
  const cart = useCart();
  const [language, setLanguage] = useState('EN');
  const languages = ['EN', 'ትግ', 'አማ'];

  return (
    <header className="sticky top-0 z-30 border-b border-ink/10 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
        <Link href="/" className="flex min-w-fit items-center gap-2 font-black tracking-tight text-ink">
          <span className="grid h-9 w-9 place-items-center rounded bg-leaf text-white">M</span>
          <span>Mekelle Market</span>
        </Link>
        <form action="/products" className="hidden flex-1 items-center rounded border border-ink/15 bg-mist px-3 sm:flex">
          <Search size={18} className="text-ink/55" />
          <input name="q" placeholder="Search teff, chargers, clothes..." className="h-10 flex-1 bg-transparent px-2 outline-none" />
        </form>
        <nav className="ml-auto flex items-center gap-1">
          <IconLink href="/products" label="Shop" icon={<Store size={20} />} />
          <IconLink href="/wishlist" label="Wishlist" icon={<Heart size={20} />} />
          <IconLink href="/vendor" label="Vendor" icon={<PackagePlus size={20} />} />
          <IconLink href="/admin" label="Admin" icon={<BarChart3 size={20} />} />
          <IconLink href="/auth" label="Login" icon={<UserRound size={20} />} />
          <button
            type="button"
            title="Switch language"
            onClick={() => setLanguage(languages[(languages.indexOf(language) + 1) % languages.length])}
            className="focus-ring hidden h-10 min-w-12 place-items-center rounded border border-ink/10 px-2 text-xs font-black sm:grid"
          >
            <span className="flex items-center gap-1"><Languages size={16} /> {language}</span>
          </button>
          <Link href="/checkout" title="Cart" className="focus-ring relative grid h-10 w-10 place-items-center rounded bg-ink text-white">
            <ShoppingCart size={20} />
            {cart.count > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-saffron px-1 text-xs font-bold text-ink">{cart.count}</span>}
          </Link>
        </nav>
      </div>
    </header>
  );
}

function IconLink({ href, label, icon }) {
  return (
    <Link href={href} title={label} className="focus-ring grid h-10 w-10 place-items-center rounded border border-transparent hover:border-ink/10 hover:bg-mist">
      {icon}
    </Link>
  );
}
