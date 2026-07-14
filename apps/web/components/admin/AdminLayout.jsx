'use client';

import { memo, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import {
  Activity,
  BarChart3,
  Bell,
  Bike,
  FileText,
  FolderTree,
  Gavel,
  Headphones,
  Home,
  Package,
  Settings,
  Shield,
  ShoppingCart,
  Store,
  Tag,
  Users,
  Wallet,
  Warehouse
} from 'lucide-react';
import { Link, usePathname } from '../../i18n/navigation.js';

const NAV_KEYS = [
  { href: '/admin', key: 'dashboard', icon: Home, exact: true },
  { href: '/admin/users', key: 'users', icon: Users },
  { href: '/admin/customers', key: 'customers', icon: Users },
  { href: '/admin/vendors', key: 'vendors', icon: Store },
  { href: '/admin/products', key: 'products', icon: Package },
  { href: '/admin/categories', key: 'categories', icon: FolderTree },
  { href: '/admin/orders', key: 'orders', icon: ShoppingCart },
  { href: '/admin/payments', key: 'payments', icon: Wallet },
  { href: '/admin/reviews', key: 'reviews', icon: Shield },
  { href: '/admin/coupons', key: 'coupons', icon: Tag },
  { href: '/admin/delivery-zones', key: 'deliveryZones', icon: Bike },
  { href: '/admin/inventory', key: 'inventory', icon: Warehouse },
  { href: '/admin/reports', key: 'reports', icon: FileText },
  { href: '/admin/analytics', key: 'analytics', icon: BarChart3 },
  { href: '/admin/notifications', key: 'notifications', icon: Bell },
  { href: '/admin/content', key: 'content', icon: FileText },
  { href: '/admin/support', key: 'support', icon: Headphones },
  { href: '/admin/disputes', key: 'disputes', icon: Gavel },
  { href: '/admin/audit-logs', key: 'auditLogs', icon: Shield },
  { href: '/admin/health', key: 'platformHealth', icon: Activity },
  { href: '/admin/settings', key: 'settings', icon: Settings },
  { href: '/admin/translations', key: 'translations', icon: FileText }
];

export const AdminLayout = memo(function AdminLayout({ children }) {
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
        <aside aria-label={t('adminNav')} className="rounded border border-ink/10 bg-white p-3 shadow-soft lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
          <p className="px-2 pb-2 text-xs font-black uppercase tracking-wide text-ink/50">{t('adminPortalLabel')}</p>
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

export function AdminSectionHeader({ title, description, action }) {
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

export function AdminCard({ children, className = '' }) {
  return <div className={`rounded border border-ink/10 bg-white p-4 shadow-soft sm:p-6 ${className}`}>{children}</div>;
}

export function AdminMetric({ icon, label, value, detail }) {
  return (
    <div className="rounded border border-ink/10 bg-white p-4 shadow-soft">
      {icon ? <div className="text-leaf [&>svg]:h-6 [&>svg]:w-6">{icon}</div> : null}
      <p className={`text-sm text-ink/60 ${icon ? 'mt-3' : ''}`}>{label}</p>
      <p className="text-2xl font-black">{value}</p>
      {detail ? <p className="text-xs font-semibold text-ink/50">{detail}</p> : null}
    </div>
  );
}

export function StatusBadge({ status }) {
  const styles = {
    approved: 'bg-leaf/10 text-leaf',
    active: 'bg-leaf/10 text-leaf',
    rejected: 'bg-clay/10 text-clay',
    hidden: 'bg-clay/10 text-clay',
    pending: 'bg-saffron/25 text-clay',
    suspended: 'bg-clay/10 text-clay',
    open: 'bg-saffron/25 text-clay',
    resolved: 'bg-leaf/10 text-leaf',
    closed: 'bg-mist text-ink/60',
    delivered: 'bg-leaf/10 text-leaf',
    cancelled: 'bg-clay/10 text-clay'
  };
  return <span className={`rounded px-2 py-1 text-xs font-bold capitalize ${styles[status] || styles.pending}`}>{status}</span>;
}
