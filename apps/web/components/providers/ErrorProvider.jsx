'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiError, NetworkError } from '../../lib/apiClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useRouter } from '../../i18n/navigation.js';

const ErrorContext = createContext(null);

export function ErrorProvider({ children }) {
  const router = useRouter();
  const { logout } = useAuth();
  const te = useTranslations('errors');
  const tc = useTranslations('common');
  const [toasts, setToasts] = useState([]);
  const [isOffline, setIsOffline] = useState(false);

  const dismissToast = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(({ type = 'info', message, duration = 4000 }) => {
    const id = crypto.randomUUID();
    setToasts((current) => [...current, { id, type, message }]);
    if (duration > 0) {
      window.setTimeout(() => dismissToast(id), duration);
    }
    return id;
  }, [dismissToast]);

  const handleError = useCallback((error, { silent = false, skipAuthRedirect = false } = {}) => {
    if (error instanceof NetworkError) {
      if (!silent) showToast({ type: 'error', message: error.message || te('network') });
      return { type: 'network', message: error.message };
    }

    if (error instanceof ApiError) {
      if (error.status === 401 && !skipAuthRedirect) {
        logout();
        if (!silent) showToast({ type: 'error', message: te('unauthorized') });
        router.push('/auth');
        return { type: 'unauthorized', message: error.message };
      }
      if (error.status === 403 && !skipAuthRedirect) {
        const pendingVendor = error.code === 'VENDOR_NOT_APPROVED'
          || /not approved yet/i.test(error.message || '');
        if (pendingVendor) {
          if (!silent) {
            showToast({
              type: 'info',
              message: error.message || 'Your vendor account is awaiting admin approval.'
            });
          }
          return { type: 'vendor_pending', message: error.message };
        }
        if (!silent) showToast({ type: 'error', message: te('forbidden') });
        router.push('/forbidden');
        return { type: 'forbidden', message: error.message };
      }
      if (!silent) showToast({ type: 'error', message: error.message || te('generic') });
      return { type: 'api', message: error.message, status: error.status };
    }

    const message = error?.message || te('generic');
    if (!silent) showToast({ type: 'error', message });
    return { type: 'unknown', message };
  }, [logout, router, showToast, te]);

  const withRetry = useCallback(async (operation, { retries = 1, onRetry } = {}) => {
    let attempt = 0;
    while (attempt <= retries) {
      try {
        return await operation();
      } catch (error) {
        if (attempt >= retries) throw error;
        attempt += 1;
        onRetry?.(attempt, error);
      }
    }
    return null;
  }, []);

  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => setIsOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    setIsOffline(typeof navigator !== 'undefined' && !navigator.onLine);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  useEffect(() => {
    const onApiError = (event) => handleError(event.detail, { silent: false });
    const onApiNetwork = (event) => handleError(event.detail, { silent: false });
    window.addEventListener('api:error', onApiError);
    window.addEventListener('api:network', onApiNetwork);
    return () => {
      window.removeEventListener('api:error', onApiError);
      window.removeEventListener('api:network', onApiNetwork);
    };
  }, [handleError]);

  const value = useMemo(() => ({
    toasts,
    isOffline,
    showToast,
    dismissToast,
    handleError,
    withRetry
  }), [toasts, isOffline, showToast, dismissToast, handleError, withRetry]);

  return (
    <ErrorContext.Provider value={value}>
      {children}
      {isOffline ? (
        <div role="status" className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded bg-clay px-4 py-2 text-sm font-bold text-white shadow-soft">
          {tc('offline')}
        </div>
      ) : null}
      <div aria-live="polite" className="fixed bottom-4 right-4 z-50 grid max-w-sm gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="alert"
            className={`rounded border px-4 py-3 text-sm font-semibold shadow-soft ${toast.type === 'error' ? 'border-clay/20 bg-clay/10 text-clay' : toast.type === 'success' ? 'border-leaf/20 bg-leaf/10 text-leaf' : 'border-ink/10 bg-white text-ink'}`}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </ErrorContext.Provider>
  );
}

export function useError() {
  const ctx = useContext(ErrorContext);
  if (!ctx) throw new Error('useError must be used within ErrorProvider');
  return ctx;
}
