'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import * as vendorService from '../services/vendorService.js';
import { invalidateVendorDashboard } from './useVendorDashboard.js';
import { useError } from '../components/providers/ErrorProvider';

export function useVendorProducts({ page = 1, limit = 20, q = '', includeInactive = false, enabled = true } = {}) {
  const { handleError } = useError();
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page, limit, total: 0 });
  const [loading, setLoading] = useState(true);
  const [debouncedQ, setDebouncedQ] = useState(q);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q), 300);
    return () => clearTimeout(timer);
  }, [q]);

  const load = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const result = await vendorService.getProducts({ page, limit, q: debouncedQ || undefined, includeInactive });
      setItems(result.items);
      setMeta(result.meta);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  }, [enabled, page, limit, debouncedQ, includeInactive, handleError]);

  useEffect(() => { load(); }, [load]);

  const create = useCallback(async (payload, files) => {
    const created = await vendorService.createProduct(payload, files);
    invalidateVendorDashboard();
    await load();
    return created;
  }, [load]);

  const update = useCallback(async (id, payload) => {
    const previous = items;
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...payload } : item)));
    try {
      const updated = await vendorService.updateProduct(id, payload);
      setItems((current) => current.map((item) => (item.id === id ? updated : item)));
      return updated;
    } catch (error) {
      setItems(previous);
      handleError(error);
      throw error;
    }
  }, [items, handleError]);

  const remove = useCallback(async (id) => {
    const previous = items;
    setItems((current) => current.filter((item) => item.id !== id));
    try {
      await vendorService.deleteProduct(id);
      invalidateVendorDashboard();
    } catch (error) {
      setItems(previous);
      handleError(error);
      throw error;
    }
  }, [items, handleError]);

  const restore = useCallback(async (id) => {
    await vendorService.restoreProduct(id);
    await load();
  }, [load]);

  return useMemo(() => ({
    items, meta, loading, reload: load, create, update, remove, restore
  }), [items, meta, loading, load, create, update, remove, restore]);
}
