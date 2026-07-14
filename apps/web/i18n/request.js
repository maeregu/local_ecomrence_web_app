import { getRequestConfig } from 'next-intl/server';
import { routing } from './routing.js';
import { loadMessages } from './loadMessages.js';

export default getRequestConfig(async ({ requestLocale }) => {
  let locale = await requestLocale;
  if (!locale || !routing.locales.includes(locale)) {
    locale = routing.defaultLocale;
  }

  return {
    locale,
    messages: await loadMessages(locale),
    onError(error) {
      if (error.code === 'MISSING_MESSAGE') {
        if (process.env.NODE_ENV !== 'production') {
          console.warn(`[i18n] ${error.message}`);
        }
      } else {
        console.error(error);
      }
    },
    getMessageFallback({ namespace, key }) {
      return `${namespace}.${key}`;
    }
  };
});
