'use client';

import { useCallback, useEffect, useState } from 'react';
import * as customerService from '../services/customerService.js';
import { invalidateCache } from '../lib/dashboardCache.js';
import { AnalyticsEvents, trackEvent } from '../lib/analytics.js';
import { useError } from '../components/providers/ErrorProvider';

export function useAddresses() {
  const { handleError, showToast } = useError();
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await customerService.getAddresses();
      setAddresses(data);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  }, [handleError]);

  useEffect(() => { load(); }, [load]);

  const addAddress = useCallback(async (payload) => {
    const previous = addresses;
    const optimistic = { ...payload, id: `temp-${Date.now()}`, is_default: payload.isDefault || addresses.length === 0 };
    setAddresses((current) => [optimistic, ...current]);
    try {
      const created = await customerService.addAddress(payload);
      setAddresses((current) => current.map((item) => (item.id === optimistic.id ? created : item)));
      invalidateCache('dashboard');
      trackEvent(AnalyticsEvents.ADDRESS_ADDED, { id: created.id });
      showToast({ type: 'success', message: 'Address saved.' });
      return created;
    } catch (error) {
      setAddresses(previous);
      handleError(error);
      throw error;
    }
  }, [addresses, handleError, showToast]);

  const updateAddress = useCallback(async (id, payload) => {
    const previous = addresses;
    setAddresses((current) => current.map((item) => (item.id === id ? { ...item, ...payload } : item)));
    try {
      const updated = await customerService.updateAddress(id, payload);
      setAddresses((current) => current.map((item) => (item.id === id ? updated : item)));
      trackEvent(AnalyticsEvents.ADDRESS_UPDATED, { id });
      showToast({ type: 'success', message: 'Address updated.' });
      return updated;
    } catch (error) {
      setAddresses(previous);
      handleError(error);
      throw error;
    }
  }, [addresses, handleError, showToast]);

  const removeAddress = useCallback(async (id) => {
    const previous = addresses;
    setAddresses((current) => current.filter((item) => item.id !== id));
    try {
      await customerService.deleteAddress(id);
      invalidateCache('dashboard');
      trackEvent(AnalyticsEvents.ADDRESS_DELETED, { id });
      showToast({ type: 'success', message: 'Address removed.' });
    } catch (error) {
      setAddresses(previous);
      handleError(error);
      throw error;
    }
  }, [addresses, handleError, showToast]);

  const makeDefault = useCallback(async (id) => {
    const previous = addresses;
    setAddresses((current) => current.map((item) => ({ ...item, is_default: item.id === id })));
    try {
      await customerService.setDefaultAddress(id);
      await load();
      showToast({ type: 'success', message: 'Default address updated.' });
    } catch (error) {
      setAddresses(previous);
      handleError(error);
      throw error;
    }
  }, [addresses, handleError, load, showToast]);

  return { addresses, loading, reload: load, addAddress, updateAddress, removeAddress, makeDefault };
}
