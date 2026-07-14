'use client';

import { AdminCard, AdminSectionHeader } from '../../../../components/admin/AdminLayout.jsx';

export default function AdminContentPage() {
  return (
    <>
      <AdminSectionHeader title="Content management" description="CMS extension point for pages, banners, and marketplace content." />
      <AdminCard>
        <p className="text-sm text-ink/70">
          Content management module is architected for future CMS integration. Platform branding and maintenance messages are configured in{' '}
          <a href="/admin/settings" className="font-bold text-leaf">Settings</a>.
        </p>
        <ul className="mt-4 list-inside list-disc text-sm text-ink/60">
          <li>Homepage hero banners</li>
          <li>Static pages (About, Terms, Privacy)</li>
          <li>Featured collections</li>
          <li>SEO metadata</li>
        </ul>
      </AdminCard>
    </>
  );
}
