'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as wishlistService from '../services/wishlistService.js';
import { useAuth } from './AuthContext.jsx';
import { invalidateCache } from '../lib/dashboardCache.js';
import { AnalyticsEvents, trackEvent } from '../lib/analytics.js';

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
  const { user } = useAuth();
  const [ids, setIds] = useState(new Set());
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (user?.role !== 'customer') {
      setIds(new Set());
      return;
    }
    setLoading(true);
    try {
      const result = await wishlistService.getWishlist({ page: 1, limit: 100 });
      setIds(new Set(result.items.map((item) => item.id)));
    } catch {
      setIds(new Set());
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const add = useCallback(async (productId) => {
    setIds((current) => new Set(current).add(productId));
    try {
      await wishlistService.addToWishlist(productId);
      invalidateCache('dashboard');
      trackEvent(AnalyticsEvents.WISHLIST_UPDATED, { action: 'add', productId });
    } catch (error) {
      setIds((current) => {
        const next = new Set(current);
        next.delete(productId);
        return next;
      });
      throw error;
    }
  }, []);

  const remove = useCallback(async (productId) => {
    setIds((current) => {
      const next = new Set(current);
      next.delete(productId);
      return next;
    });
    try {
      await wishlistService.removeFromWishlist(productId);
      invalidateCache('dashboard');
      trackEvent(AnalyticsEvents.WISHLIST_UPDATED, { action: 'remove', productId });
    } catch (error) {
      await load();
      throw error;
    }
  }, [load]);

  const toggle = useCallback(async (productId) => {
    if (ids.has(productId)) return remove(productId);
    return add(productId);
  }, [add, ids, remove]);

  const value = useMemo(() => ({
    ids,
    loading,
    isSaved: (productId) => ids.has(productId),
    add,
    remove,
    toggle,
    reload: load
  }), [ids, loading, add, remove, toggle, load]);

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlistContext() {
  return useContext(WishlistContext);
}
