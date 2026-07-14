import { defineRouting } from 'next-intl/routing';

export const locales = ['en', 'ti', 'am'];
export const defaultLocale = 'en';

export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: 'always',
  localeDetection: true
});

export const localeLabels = {
  en: 'EN',
  ti: 'ትግ',
  am: 'አማ'
};

export const localeNames = {
  en: 'English',
  ti: 'ትግርኛ',
  am: 'አማርኛ'
};
