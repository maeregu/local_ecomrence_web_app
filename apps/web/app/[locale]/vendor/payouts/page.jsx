'use client';

import { VendorCard, VendorSectionHeader } from '../../../../components/vendor/VendorLayout.jsx';

export default function VendorPayoutsPage() {
  return (
    <>
      <VendorSectionHeader title="Payouts" description="Payment settlements and payout history." />
      <VendorCard>
        <p className="text-sm text-ink/70">Payout processing is ready for integration with Telebirr, CBE Birr, and bank settlement providers. Vendor earnings will appear here once payment settlements are enabled.</p>
        <p className="mt-3 text-2xl font-black">Pending payout: —</p>
      </VendorCard>
    </>
  );
}
