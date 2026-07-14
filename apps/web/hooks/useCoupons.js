'use client';

import { useCallback, useEffect, useState } from 'react';
import * as vendorService from '../services/vendorService.js';
import { useError } from '../components/providers/ErrorProvider';

export function useCoupons() {
  const { handleError, showToast } = useError();
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setCoupons(await vendorService.getCoupons());
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  }, [handleError]);

  useEffect(() => { load(); }, [load]);

  const create = useCallback(async (payload) => {
    const created = await vendorService.createCoupon(payload);
    setCoupons((current) => [created, ...current]);
    showToast({ type: 'success', message: 'Coupon created.' });
    return created;
  }, [showToast]);

  const update = useCallback(async (id, payload) => {
    const updated = await vendorService.updateCoupon(id, payload);
    setCoupons((current) => current.map((c) => (c.id === id ? updated : c)));
    return updated;
  }, []);

  const remove = useCallback(async (id) => {
    await vendorService.deleteCoupon(id);
    setCoupons((current) => current.filter((c) => c.id !== id));
  }, []);

  return { coupons, loading, reload: load, create, update, remove };
}
