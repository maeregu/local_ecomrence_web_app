'use client';

import { useCallback, useEffect, useState } from 'react';
import * as vendorService from '../services/vendorService.js';
import { useError } from '../components/providers/ErrorProvider';

const CACHE_TTL = 60_000;
let dashboardCache = null;
let dashboardCacheAt = 0;

export function useVendorDashboard() {
  const { handleError } = useError();
  const [data, setData] = useState(dashboardCache);
  const [loading, setLoading] = useState(!dashboardCache);

  const load = useCallback(async (force = false) => {
    if (!force && dashboardCache && Date.now() - dashboardCacheAt < CACHE_TTL) {
      setData(dashboardCache);
      setLoading(false);
      return dashboardCache;
    }
    setLoading(true);
    try {
      const next = await vendorService.getDashboard();
      dashboardCache = next;
      dashboardCacheAt = Date.now();
      setData(next);
      return next;
    } catch (error) {
      handleError(error);
      return null;
    } finally {
      setLoading(false);
    }
  }, [handleError]);

  useEffect(() => { load(); }, [load]);
  return { data, loading, reload: () => load(true) };
}

export function invalidateVendorDashboard() {
  dashboardCache = null;
  dashboardCacheAt = 0;
}
