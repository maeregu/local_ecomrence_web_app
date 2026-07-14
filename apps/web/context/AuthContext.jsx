'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as authService from '../services/authService.js';
import { getToken, isLoggedIn, removeToken } from '../lib/token.js';
import { LOCALE_COOKIE, isValidLocale } from '../i18n/config.js';

const AuthContext = createContext(null);

function syncPreferredLanguageCookie(preferredLanguage) {
  if (typeof document === 'undefined') return;
  if (!isValidLocale(preferredLanguage)) return;
  document.cookie = `${LOCALE_COOKIE}=${preferredLanguage};path=/;max-age=31536000;samesite=lax`;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const restoreSession = useCallback(async () => {
    if (!isLoggedIn()) {
      removeToken();
      setUser(null);
      return null;
    }
    const profile = await authService.getProfile();
    setUser(profile);
    syncPreferredLanguageCookie(profile?.preferred_language);
    return profile;
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      if (!getToken()) {
        if (active) {
          setUser(null);
          setLoading(false);
        }
        return;
      }

      try {
        const profile = await authService.getProfile();
        if (active) {
          setUser(profile);
          syncPreferredLanguageCookie(profile?.preferred_language);
        }
      } catch {
        authService.logoutLocal();
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const result = await authService.login(credentials);
    if (result.twoFactorRequired) return result;
    setUser(result.user);
    syncPreferredLanguageCookie(result.user?.preferred_language);
    return result;
  }, []);

  const verify2FA = useCallback(async (payload) => {
    const result = await authService.verify2FA(payload);
    setUser(result.user);
    syncPreferredLanguageCookie(result.user?.preferred_language);
    return result;
  }, []);

  const register = useCallback(async (payload) => {
    const result = await authService.register(payload);
    setUser(result.user);
    syncPreferredLanguageCookie(result.user?.preferred_language);
    return result;
  }, []);

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const profile = await restoreSession();
    return profile;
  }, [restoreSession]);

  const updateProfile = useCallback(async (payload) => {
    const profile = await authService.updateProfile(payload);
    setUser(profile);
    syncPreferredLanguageCookie(profile?.preferred_language);
    return profile;
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    isAuthenticated: Boolean(user),
    login,
    logout,
    register,
    verify2FA,
    refreshProfile,
    updateProfile
  }), [user, loading, login, logout, register, verify2FA, refreshProfile, updateProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
