'use client';

import { useCallback, useEffect, useState } from 'react';
import * as customerService from '../services/customerService.js';
import { AnalyticsEvents, trackEvent } from '../lib/analytics.js';
import { useError } from '../components/providers/ErrorProvider';

export function useSecurity() {
  const { handleError, showToast } = useError();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const overview = await customerService.getSecurityOverview();
      setData(overview);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  }, [handleError]);

  useEffect(() => { load(); }, [load]);

  const changePassword = useCallback(async (payload) => {
    try {
      await customerService.changePassword(payload);
      trackEvent(AnalyticsEvents.PASSWORD_CHANGED);
      showToast({ type: 'success', message: 'Password updated successfully.' });
    } catch (error) {
      handleError(error);
      throw error;
    }
  }, [handleError, showToast]);

  const logoutAllDevices = useCallback(async () => {
    try {
      await customerService.logoutAllDevices();
      showToast({ type: 'success', message: 'Signed out of all other devices.' });
      await load();
    } catch (error) {
      handleError(error);
      throw error;
    }
  }, [handleError, load, showToast]);

  return { data, loading, reload: load, changePassword, logoutAllDevices };
}
