import { NAMESPACES } from './config.js';

const cache = new Map();

export async function loadMessages(locale) {
  const cacheKey = locale;
  if (cache.has(cacheKey)) return cache.get(cacheKey);

  const entries = await Promise.all(
    NAMESPACES.map(async (namespace) => {
      const mod = await import(`../messages/${locale}/${namespace}.json`);
      return [namespace, mod.default];
    })
  );

  const messages = Object.fromEntries(entries);
  cache.set(cacheKey, messages);
  return messages;
}

export function reportMissingTranslation({ namespace, key, locale }) {
  if (process.env.NODE_ENV === 'production') return;
  console.warn(`[i18n] Missing translation: ${locale}.${namespace}.${key}`);
}
