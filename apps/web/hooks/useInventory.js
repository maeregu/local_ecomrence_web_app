'use client';

import { useCallback, useEffect, useState } from 'react';
import * as vendorService from '../services/vendorService.js';
import { invalidateVendorDashboard } from './useVendorDashboard.js';
import { useError } from '../components/providers/ErrorProvider';

export function useInventory({ page = 1, limit = 50, lowStockOnly = false } = {}) {
  const { handleError, showToast } = useError();
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page, limit });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await vendorService.getInventory({ page, limit, lowStockOnly });
      setItems(result.items);
      setMeta(result.meta);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  }, [page, limit, lowStockOnly, handleError]);

  useEffect(() => { load(); }, [load]);

  const bulkUpdate = useCallback(async (updates) => {
    const previous = items;
    setItems((current) => current.map((item) => {
      const update = updates.find((u) => u.productId === item.id);
      return update ? { ...item, stock: update.stock } : item;
    }));
    try {
      await vendorService.updateInventory(updates);
      invalidateVendorDashboard();
      showToast({ type: 'success', message: 'Inventory updated.' });
      await load();
    } catch (error) {
      setItems(previous);
      handleError(error);
      throw error;
    }
  }, [items, handleError, load, showToast]);

  return { items, meta, loading, reload: load, bulkUpdate };
}
