'use client';

import { useCallback, useEffect, useState } from 'react';
import * as customerService from '../services/customerService.js';
import { invalidateCache } from '../lib/dashboardCache.js';
import { useError } from '../components/providers/ErrorProvider';

export function useRecentlyViewed({ enabled = true } = {}) {
  const { handleError } = useError();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const data = await customerService.getRecentlyViewed();
      setItems(data);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  }, [enabled, handleError]);

  useEffect(() => { load(); }, [load]);

  const clear = useCallback(async () => {
    try {
      await customerService.clearRecentlyViewed();
      setItems([]);
      invalidateCache('dashboard');
    } catch (error) {
      handleError(error);
    }
  }, [handleError]);

  return { items, loading, reload: load, clear };
}
