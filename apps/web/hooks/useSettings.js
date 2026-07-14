'use client';

import { useCallback, useEffect, useState } from 'react';
import * as customerService from '../services/customerService.js';
import { AnalyticsEvents, trackEvent } from '../lib/analytics.js';
import { useError } from '../components/providers/ErrorProvider';

export function useSettings() {
  const { handleError, showToast } = useError();
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await customerService.getSettings();
      setSettings(data);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  }, [handleError]);

  useEffect(() => { load(); }, [load]);

  const update = useCallback(async (payload) => {
    const previous = settings;
    setSettings((current) => ({ ...current, ...payload }));
    try {
      const updated = await customerService.updateSettings(payload);
      setSettings(updated);
      trackEvent(AnalyticsEvents.SETTINGS_UPDATED, payload);
      showToast({ type: 'success', message: 'Settings saved.' });
      return updated;
    } catch (error) {
      setSettings(previous);
      handleError(error);
      throw error;
    }
  }, [handleError, settings, showToast]);

  return { settings, loading, reload: load, update };
}
