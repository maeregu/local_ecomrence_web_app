'use client';

import { useCallback, useEffect, useState } from 'react';
import * as vendorService from '../services/vendorService.js';
import { useError } from '../components/providers/ErrorProvider';

export function useAnalytics({ period = 'month', from, to } = {}) {
  const { handleError } = useError();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await vendorService.getAnalytics({ period, from, to }));
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  }, [period, from, to, handleError]);

  useEffect(() => { load(); }, [load]);
  return { data, loading, reload: load };
}
