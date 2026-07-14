'use client';

import { useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import * as customerService from '../../services/customerService.js';

export function RecentlyViewedTracker({ productId }) {
  const { user } = useAuth();

  useEffect(() => {
    if (!user || user.role !== 'customer' || !productId) return;
    customerService.recordProductView(productId).catch(() => {});
  }, [productId, user]);

  return null;
}
