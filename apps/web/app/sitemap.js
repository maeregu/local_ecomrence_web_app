import { API_URL } from '../lib/apiClient.js';
import { routing } from '../i18n/routing.js';

const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

function localizedRoutes(path, lastModified, changeFrequency, priority) {
  return routing.locales.map((locale) => ({
    url: `${SITE}/${locale}${path}`,
    lastModified,
    changeFrequency,
    priority,
    alternates: {
      languages: Object.fromEntries(routing.locales.map((l) => [l, `${SITE}/${l}${path}`]))
    }
  }));
}

export default async function sitemap() {
  const base = API_URL || 'http://localhost:4000';
  let products = [];
  let collections = [];
  try {
    const [pRes, cRes] = await Promise.all([
      fetch(`${base}/api/products?limit=60`, { next: { revalidate: 3600 } }),
      fetch(`${base}/api/marketplace/collections`, { next: { revalidate: 3600 } })
    ]);
    if (pRes.ok) products = (await pRes.json()).data || [];
    if (cRes.ok) collections = (await cRes.json()).data || [];
  } catch { /* offline build */ }

  const now = new Date();
  const staticPaths = ['', '/products', '/auth', '/checkout'];
  const staticRoutes = staticPaths.flatMap((path) => localizedRoutes(
    path,
    now,
    path === '' ? 'daily' : 'weekly',
    path === '' ? 1 : 0.8
  ));

  const productRoutes = products.flatMap((p) => localizedRoutes(
    `/products/${p.slug}`,
    p.updated_at ? new Date(p.updated_at) : now,
    'weekly',
    0.7
  ));

  const collectionRoutes = collections.flatMap((c) => localizedRoutes(
    `/collections/${c.slug}`,
    now,
    'daily',
    0.75
  ));

  return [...staticRoutes, ...collectionRoutes, ...productRoutes];
}
