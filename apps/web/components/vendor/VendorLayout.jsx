'use client';

import { memo, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import {
  BarChart3,
  Bell,
  Bike,
  FolderTree,
  Home,
  MessageSquare,
  Package,
  PackagePlus,
  Settings,
  Star,
  Tag,
  Users,
  WalletCards,
  Warehouse
} from 'lucide-react';
import { Link, usePathname } from '../../i18n/navigation.js';

const NAV_KEYS = [
  { href: '/vendor', key: 'overview', icon: Home, exact: true },
  { href: '/vendor/products', key: 'products', icon: PackagePlus },
  { href: '/vendor/orders', key: 'orders', icon: Package },
  { href: '/vendor/inventory', key: 'inventory', icon: Warehouse },
  { href: '/vendor/delivery-zones', key: 'deliveryZones', icon: Bike },
  { href: '/vendor/coupons', key: 'coupons', icon: Tag },
  { href: '/vendor/analytics', key: 'analytics', icon: BarChart3 },
  { href: '/vendor/customers', key: 'customers', icon: Users },
  { href: '/vendor/reviews', key: 'reviews', icon: Star },
  { href: '/vendor/messages', key: 'messages', icon: MessageSquare },
  { href: '/vendor/categories', key: 'categories', icon: FolderTree },
  { href: '/vendor/payouts', key: 'payouts', icon: WalletCards },
  { href: '/vendor/settings', key: 'storeSettings', icon: Settings },
  { href: '/vendor/notifications', key: 'notifications', icon: Bell }
];

export const VendorLayout = memo(function VendorLayout({ children }) {
  const pathname = usePathname();
  const t = useTranslations('navigation');
  const activeHref = useMemo(() => {
    const match = NAV_KEYS.find((item) => (
      item.exact ? pathname === item.href : pathname.startsWith(item.href)
    ));
    return match?.href;
  }, [pathname]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <aside aria-label={t('vendorNav')} className="rounded border border-ink/10 bg-white p-3 shadow-soft">
          <p className="px-2 pb-2 text-xs font-black uppercase tracking-wide text-ink/50">{t('vendorPortalLabel')}</p>
          <nav className="grid gap-1">
            {NAV_KEYS.map((item) => {
              const Icon = item.icon;
              const active = activeHref === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`focus-ring flex items-center gap-2 rounded px-3 py-2 text-sm font-bold ${active ? 'bg-leaf/10 text-leaf' : 'text-ink/75 hover:bg-mist'}`}
                >
                  <Icon size={18} aria-hidden="true" />
                  {t(item.key)}
                </Link>
              );
            })}
          </nav>
        </aside>
        <section className="min-w-0">{children}</section>
      </div>
    </div>
  );
});

export function VendorSectionHeader({ title, description, action }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-3xl font-black">{title}</h1>
        {description ? <p className="text-ink/65">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function VendorCard({ children, className = '' }) {
  return <div className={`rounded border border-ink/10 bg-white p-4 shadow-soft sm:p-6 ${className}`}>{children}</div>;
}

export function VendorMetric({ icon, label, value }) {
  return (
    <div className="rounded border border-ink/10 bg-white p-4 shadow-soft">
      {icon ? <div className="text-leaf [&>svg]:h-6 [&>svg]:w-6">{icon}</div> : null}
      <p className={`text-sm text-ink/60 ${icon ? 'mt-3' : ''}`}>{label}</p>
      <p className="text-2xl font-black">{value}</p>
    </div>
  );
}
