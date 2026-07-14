'use client';

import { memo, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import {
  Bell,
  Heart,
  History,
  Home,
  MapPin,
  MessageSquare,
  Package,
  Settings,
  Shield,
  UserRound
} from 'lucide-react';
import { Link, usePathname } from '../../i18n/navigation.js';

const NAV_KEYS = [
  { href: '/account', key: 'overview', icon: Home, exact: true },
  { href: '/account/orders', key: 'orders', icon: Package },
  { href: '/account/addresses', key: 'savedAddresses', icon: MapPin },
  { href: '/account/profile', key: 'profile', icon: UserRound },
  { href: '/account/security', key: 'security', icon: Shield },
  { href: '/account/notifications', key: 'notifications', icon: Bell },
  { href: '/account/wishlist', key: 'wishlist', icon: Heart },
  { href: '/account/messages', key: 'messages', icon: MessageSquare },
  { href: '/account/recently-viewed', key: 'recentlyViewed', icon: History },
  { href: '/account/settings', key: 'settings', icon: Settings }
];

export const DashboardLayout = memo(function DashboardLayout({ children }) {
  const pathname = usePathname();
  const t = useTranslations('navigation');
  const tn = useTranslations('navigation');

  const activeHref = useMemo(() => {
    const match = NAV_KEYS.find((item) => (
      item.exact ? pathname === item.href : pathname.startsWith(item.href)
    ));
    return match?.href;
  }, [pathname]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <aside aria-label={tn('customerNav')} className="rounded border border-ink/10 bg-white p-3 shadow-soft">
          <p className="px-2 pb-2 text-xs font-black uppercase tracking-wide text-ink/50">{tn('myAccountLabel')}</p>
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

export function SectionHeader({ title, description, action }) {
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

export function VendorSectionHeader(props) {
  return <SectionHeader {...props} />;
}

export function AdminSectionHeader(props) {
  return <SectionHeader {...props} />;
}

export function DashboardCard({ children, className = '' }) {
  return <div className={`rounded border border-ink/10 bg-white p-4 shadow-soft sm:p-6 ${className}`}>{children}</div>;
}

export function StatCard({ label, value, href }) {
  return (
    <Link href={href} className="focus-ring rounded border border-ink/10 bg-white p-4 shadow-soft hover:border-leaf/30">
      <p className="text-sm text-ink/60">{label}</p>
      <p className="text-2xl font-black">{value}</p>
    </Link>
  );
}
