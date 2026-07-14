'use client';

import { useCallback } from 'react';
import { useLocale } from 'next-intl';
import { useRouter, usePathname } from '../i18n/navigation.js';
import { LOCALE_COOKIE, isValidLocale } from '../i18n/config.js';
import { useAuth } from '../context/AuthContext.jsx';

export function useLocaleSwitch() {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const { user, updateProfile } = useAuth();

  const switchLocale = useCallback(async (nextLocale) => {
    if (!isValidLocale(nextLocale) || nextLocale === locale) return;

    document.cookie = `${LOCALE_COOKIE}=${nextLocale};path=/;max-age=31536000;samesite=lax`;
    document.documentElement.lang = nextLocale;

    if (user?.id) {
      try {
        await updateProfile({ preferred_language: nextLocale });
      } catch {
        /* profile sync is best-effort */
      }
    }

    router.replace(pathname, { locale: nextLocale });
  }, [locale, pathname, router, updateProfile, user?.id]);

  return { locale, switchLocale };
}
