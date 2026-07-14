import { LOCALE_COOKIE, isValidLocale } from '../i18n/config.js';

export function getClientLocale() {
  if (typeof document === 'undefined') return 'en';
  const match = document.cookie.match(new RegExp(`${LOCALE_COOKIE}=([^;]+)`));
  const cookieLocale = match?.[1];
  if (isValidLocale(cookieLocale)) return cookieLocale;
  const htmlLocale = document.documentElement.lang;
  if (isValidLocale(htmlLocale)) return htmlLocale;
  return 'en';
}
