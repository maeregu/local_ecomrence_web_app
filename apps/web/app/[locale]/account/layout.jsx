'use client';

import { DashboardLayout } from '../../../components/dashboard/DashboardLayout.jsx';
import { AuthGuard } from '../../../components/guards/AuthGuard.jsx';

export default function AccountLayout({ children }) {
  return (
    <AuthGuard>
      <DashboardLayout>{children}</DashboardLayout>
    </AuthGuard>
  );
}
