'use client';

import { useCallback, useEffect, useState } from 'react';
import * as vendorService from '../services/vendorService.js';
import { useError } from '../components/providers/ErrorProvider';

export function useDeliveryZones() {
  const { handleError, showToast } = useError();
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setZones(await vendorService.getDeliveryZones());
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  }, [handleError]);

  useEffect(() => { load(); }, [load]);

  const save = useCallback(async (nextZones) => {
    const updated = await vendorService.updateDeliveryZones(nextZones);
    setZones(updated);
    showToast({ type: 'success', message: 'Delivery zones saved.' });
    return updated;
  }, [showToast]);

  const remove = useCallback(async (id) => {
    await vendorService.deleteDeliveryZone(id);
    setZones((current) => current.filter((z) => z.id !== id));
  }, []);

  return { zones, loading, reload: load, save, remove };
}
