export const NAMESPACES = [
  'common',
  'navigation',
  'auth',
  'products',
  'cart',
  'checkout',
  'orders',
  'customer',
  'vendor',
  'admin',
  'payments',
  'notifications',
  'validation',
  'errors',
  'emails',
  'seo'
];

export const LOCALE_COOKIE = 'NEXT_LOCALE';
export const LOCALE_HEADER = 'Accept-Language';

export function isValidLocale(locale) {
  return ['en', 'ti', 'am'].includes(locale);
}

export function resolveIntlLocale(locale) {
  const map = { en: 'en-ET', ti: 'ti-ET', am: 'am-ET' };
  return map[locale] || 'en-ET';
}
