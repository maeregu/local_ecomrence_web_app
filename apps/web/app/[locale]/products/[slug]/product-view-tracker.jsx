'use client';

import { RecentlyViewedTracker } from '../../../../components/dashboard/RecentlyViewedTracker.jsx';

export function ProductViewTracker({ productId }) {
  return <RecentlyViewedTracker productId={productId} />;
}
