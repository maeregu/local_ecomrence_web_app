'use client';

import { useEffect, useState } from 'react';
import { BarChart3, Bell, Heart, Languages, PackagePlus, ShoppingCart, Store, UserRound } from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';
import { SearchAutocomplete } from './marketplace/SearchAutocomplete.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { formatEtb } from '../lib/format.js';
import { Link } from '../i18n/navigation.js';
import { localeLabels } from '../i18n/routing.js';
import { useLocaleSwitch } from '../hooks/useLocaleSwitch.js';
import * as notificationService from '../services/notificationService.js';

export function Header() {
  const cart = useCart();
  const { user, loading, logout } = useAuth();
  const locale = useLocale();
  const { switchLocale } = useLocaleSwitch();
  const t = useTranslations('navigation');
  const tc = useTranslations('common');
  const [unreadCount, setUnreadCount] = useState(0);
  const locales = ['en', 'ti', 'am'];
  const cartTitle = cart.count > 0
    ? t('cartWithItems', { count: cart.count, total: formatEtb(cart.subtotal, locale) })
    : t('cart');

  useEffect(() => {
    if (user?.role !== 'customer') {
      setUnreadCount(0);
      return;
    }
    notificationService.getUnreadCount()
      .then((count) => setUnreadCount(count || 0))
      .catch(() => setUnreadCount(0));
  }, [user]);

  const cycleLanguage = () => {
    const index = locales.indexOf(locale);
    switchLocale(locales[(index + 1) % locales.length]);
  };

  if (loading) {
    return (
      <header className="sticky top-0 z-30 border-b border-ink/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <div className="h-9 w-40 animate-pulse rounded bg-ink/10" />
          <div className="ml-auto h-10 w-48 animate-pulse rounded bg-ink/10" />
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 border-b border-ink/10 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
        <Link href="/" className="flex min-w-fit items-center gap-2 font-black tracking-tight text-ink">
          <span className="grid h-9 w-9 place-items-center rounded bg-leaf text-white">M</span>
          <span>{tc('appName')}</span>
        </Link>
        <SearchAutocomplete />
        <nav className="ml-auto flex items-center gap-1">
          <IconLink href="/products" label={t('shop')} icon={<Store size={20} />} />
          <IconLink href="/account/wishlist" label={t('wishlist')} icon={<Heart size={20} />} />
          {user?.role === 'customer' ? (
            <>
              <IconLink href="/account" label={t('myAccount')} icon={<UserRound size={20} />} />
              <IconLink href="/account/orders" label={t('orders')} icon={<PackagePlus size={20} />} />
              <Link href="/account/notifications" title={t('notifications')} className="focus-ring relative grid h-10 w-10 place-items-center rounded border border-transparent hover:border-ink/10 hover:bg-mist">
                <Bell size={20} />
                {unreadCount > 0 ? <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-clay px-1 text-xs font-bold text-white">{unreadCount}</span> : null}
              </Link>
            </>
          ) : null}
          {user?.role === 'vendor' || user?.role === 'admin' ? (
            <IconLink href="/vendor" label={t('vendorPortal')} icon={<PackagePlus size={20} />} />
          ) : null}
          {user?.role === 'admin' ? (
            <IconLink href="/admin" label={t('adminPortal')} icon={<BarChart3 size={20} />} />
          ) : null}
          {user ? (
            <button type="button" title={t('logout')} onClick={logout} className="focus-ring hidden h-10 rounded border border-ink/10 px-3 text-xs font-bold sm:inline-flex sm:items-center">
              {t('logout')}
            </button>
          ) : (
            <IconLink href="/auth" label={t('login')} icon={<UserRound size={20} />} />
          )}
          <button
            type="button"
            title={tc('switchLanguage')}
            onClick={cycleLanguage}
            className="focus-ring hidden h-10 min-w-12 place-items-center rounded border border-ink/10 px-2 text-xs font-black sm:grid"
            aria-label={tc('switchLanguage')}
          >
            <span className="flex items-center gap-1"><Languages size={16} /> {localeLabels[locale]}</span>
          </button>
          <Link href="/checkout" title={cartTitle} className="focus-ring relative grid h-10 w-10 place-items-center rounded bg-ink text-white">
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
    <Link href={href} title={label} aria-label={label} className="focus-ring grid h-10 w-10 place-items-center rounded border border-transparent hover:border-ink/10 hover:bg-mist">
      {icon}
    </Link>
  );
}
