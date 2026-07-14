'use client';

import { AdminGuard } from '../../../components/guards/AdminGuard.jsx';
import { AdminLayout } from '../../../components/admin/AdminLayout.jsx';

export default function AdminPortalLayout({ children }) {
  return (
    <AdminGuard>
      <AdminLayout>{children}</AdminLayout>
    </AdminGuard>
  );
}
