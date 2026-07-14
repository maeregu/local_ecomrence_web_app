'use client';

import { useCallback, useEffect, useState } from 'react';
import * as orderService from '../services/orderService.js';
import { useError } from '../components/providers/ErrorProvider';

export function useOrder(orderId, { enabled = true } = {}) {
  const { handleError } = useError();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!enabled || !orderId) return null;
    setLoading(true);
    try {
      const data = await orderService.getOrder(orderId);
      setOrder(data);
      return data;
    } catch (error) {
      handleError(error);
      return null;
    } finally {
      setLoading(false);
    }
  }, [enabled, orderId, handleError]);

  useEffect(() => {
    reload();
  }, [reload]);

  const cancelOrder = useCallback(async (reason) => {
    const data = await orderService.cancelOrder(orderId, reason);
    setOrder((current) => ({ ...current, ...data }));
    return data;
  }, [orderId]);

  const updateStatus = useCallback(async (status, reason) => {
    const data = await orderService.updateOrderStatus(orderId, status, reason);
    setOrder((current) => ({ ...current, ...data }));
    await reload();
    return data;
  }, [orderId, reload]);

  return { order, loading, reload, cancelOrder, updateStatus };
}
