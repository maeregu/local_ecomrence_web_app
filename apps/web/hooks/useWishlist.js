'use client';

import { useCallback, useEffect, useState } from 'react';
import * as wishlistService from '../services/wishlistService.js';
import { invalidateCache } from '../lib/dashboardCache.js';
import { AnalyticsEvents, trackEvent } from '../lib/analytics.js';
import { useError } from '../components/providers/ErrorProvider';

export function useWishlist({ page = 1, limit = 12, enabled = true } = {}) {
  const { handleError } = useError();
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page, limit, total: 0 });
  const [loading, setLoading] = useState(true);
  const [ids, setIds] = useState(new Set());

  const load = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const result = await wishlistService.getWishlist({ page, limit });
      setItems(result.items);
      setMeta(result.meta);
      setIds(new Set(result.items.map((item) => item.id)));
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  }, [enabled, page, limit, handleError]);

  useEffect(() => { load(); }, [load]);

  const add = useCallback(async (productId) => {
    setIds((current) => new Set(current).add(productId));
    try {
      await wishlistService.addToWishlist(productId);
      invalidateCache('dashboard');
      trackEvent(AnalyticsEvents.WISHLIST_UPDATED, { action: 'add', productId });
      await load();
    } catch (error) {
      setIds((current) => {
        const next = new Set(current);
        next.delete(productId);
        return next;
      });
      handleError(error);
    }
  }, [handleError, load]);

  const remove = useCallback(async (productId) => {
    setIds((current) => {
      const next = new Set(current);
      next.delete(productId);
      return next;
    });
    setItems((current) => current.filter((item) => item.id !== productId));
    try {
      await wishlistService.removeFromWishlist(productId);
      invalidateCache('dashboard');
      trackEvent(AnalyticsEvents.WISHLIST_UPDATED, { action: 'remove', productId });
    } catch (error) {
      handleError(error);
      load();
    }
  }, [handleError, load]);

  const toggle = useCallback(async (productId) => {
    if (ids.has(productId)) return remove(productId);
    return add(productId);
  }, [add, ids, remove]);

  return { items, meta, ids, loading, reload: load, add, remove, toggle, isSaved: (productId) => ids.has(productId) };
}
