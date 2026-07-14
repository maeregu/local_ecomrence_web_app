'use client';

import { VendorGuard } from '../../../components/guards/VendorGuard.jsx';
import { VendorLayout } from '../../../components/vendor/VendorLayout.jsx';

export default function VendorPortalLayout({ children }) {
  return (
    <VendorGuard>
      <VendorLayout>{children}</VendorLayout>
    </VendorGuard>
  );
}
