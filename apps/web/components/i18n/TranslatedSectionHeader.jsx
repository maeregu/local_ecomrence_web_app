'use client';

import { useTranslations } from 'next-intl';
import { SectionHeader, VendorSectionHeader, AdminSectionHeader } from '../dashboard/DashboardLayout.jsx';

export function CustomerSectionHeader({ section, ...props }) {
  const t = useTranslations('customer');
  return (
    <SectionHeader
      title={t(`${section}.title`)}
      description={t(`${section}.description`)}
      {...props}
    />
  );
}

export function VendorPageHeader({ section, values, ...props }) {
  const t = useTranslations('vendor');
  return (
    <VendorSectionHeader
      title={t(`${section}.title`, values)}
      description={t(`${section}.description`, values)}
      {...props}
    />
  );
}

export function AdminPageHeader({ section, values, ...props }) {
  const t = useTranslations('admin');
  return (
    <AdminSectionHeader
      title={t(`${section}.title`, values)}
      description={t(`${section}.description`, values)}
      {...props}
    />
  );
}
