'use client';

import { useCallback, useEffect, useState } from 'react';
import * as vendorService from '../services/vendorService.js';
import { useError } from '../components/providers/ErrorProvider';

export function useVendorOrders({ page = 1, limit = 20, status, q, enabled = true } = {}) {
  const { handleError } = useError();
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page, limit });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const result = await vendorService.getOrders({ page, limit, status, q });
      setItems(result.items);
      setMeta(result.meta);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  }, [enabled, page, limit, status, q, handleError]);

  useEffect(() => { load(); }, [load]);

  const updateStatus = useCallback(async (id, nextStatus, options) => {
    await vendorService.updateOrderStatus(id, nextStatus, options);
    await load();
  }, [load]);

  return { items, meta, loading, reload: load, updateStatus };
}

export function useVendorOrder(orderId) {
  const { handleError } = useError();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    try {
      setOrder(await vendorService.getOrder(orderId));
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  }, [orderId, handleError]);

  useEffect(() => { load(); }, [load]);

  const updateStatus = useCallback(async (status, options) => {
    const updated = await vendorService.updateOrderStatus(orderId, status, options);
    setOrder((current) => ({ ...current, ...updated }));
    return updated;
  }, [orderId]);

  return { order, loading, reload: load, updateStatus };
}
