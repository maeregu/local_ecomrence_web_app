'use client';

import { useCallback, useEffect, useState } from 'react';
import * as orderService from '../services/orderService.js';
import { useError } from '../components/providers/ErrorProvider';
import { useAuth } from '../context/AuthContext.jsx';

export function useOrders({ scope = 'vendor', status, page = 1, limit = 10, q, sort, enabled = true } = {}) {
  const { user } = useAuth();
  const { handleError } = useError();
  const [orders, setOrders] = useState([]);
  const [meta, setMeta] = useState({ page, limit });
  const [loading, setLoading] = useState(true);

  const loadOrders = useCallback(async () => {
    if (!enabled || !user) return;
    setLoading(true);
    try {
      const result = scope === 'parent'
        ? await orderService.getParentOrders({ page, limit, status, q, sort })
        : await orderService.getOrders({ page, limit, status });
      setOrders(result.orders);
      setMeta(result.meta);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  }, [enabled, user, scope, page, limit, status, q, sort, handleError]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  return { orders, meta, loading, reload: loadOrders };
}
