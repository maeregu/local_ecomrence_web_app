'use client';

import { useCallback, useEffect, useState } from 'react';
import * as customerService from '../services/customerService.js';
import { getCached, setCached } from '../lib/dashboardCache.js';
import { useError } from '../components/providers/ErrorProvider';

const CACHE_KEY = 'dashboard:overview';

export function useDashboard({ enabled = true } = {}) {
  const { handleError } = useError();
  const [data, setData] = useState(() => getCached(CACHE_KEY));
  const [loading, setLoading] = useState(!getCached(CACHE_KEY));

  const load = useCallback(async (force = false) => {
    if (!enabled) return;
    if (!force) {
      const cached = getCached(CACHE_KEY);
      if (cached) {
        setData(cached);
        setLoading(false);
        return cached;
      }
    }
    setLoading(true);
    try {
      const next = await customerService.getDashboard();
      setCached(CACHE_KEY, next);
      setData(next);
      return next;
    } catch (error) {
      handleError(error);
      return null;
    } finally {
      setLoading(false);
    }
  }, [enabled, handleError]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, loading, reload: () => load(true) };
}
