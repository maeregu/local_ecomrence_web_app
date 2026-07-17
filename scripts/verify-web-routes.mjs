const routes = [
  '/en',
  '/en/products',
  '/en/products?category=food',
  '/en/products/tigray-honey-1kg',
  '/en/checkout',
  '/en/cart',
  '/en/auth',
  '/en/auth?role=vendor',
  '/en/wishlist',
  '/en/orders',
  '/en/profile',
  '/en/account',
  '/en/account/orders',
  '/en/account/profile',
  '/en/account/wishlist',
  '/en/vendor',
  '/en/vendor/products',
  '/en/vendor/orders',
  '/en/admin',
  '/en/admin/products',
  '/en/collections/featured',
  '/en/forbidden'
];

const baseUrl = process.env.WEB_URL || 'http://127.0.0.1:3000';
const failures = [];

for (const route of routes) {
  const url = `${baseUrl}${route}`;
  try {
    const response = await fetch(url, { redirect: 'manual' });
    const ok = response.status >= 200 && response.status < 400;
    console.log(`${ok ? 'OK ' : 'FAIL'} ${response.status} ${route}`);
    if (!ok) failures.push({ route, status: response.status });
  } catch (error) {
    console.log(`FAIL ERR ${route} :: ${error.message}`);
    failures.push({ route, status: 'ERR', error: error.message });
  }
}

if (failures.length) {
  console.error(`\n${failures.length} route(s) failed verification.`);
  process.exit(1);
}

console.log(`\nAll ${routes.length} web routes responded successfully.`);
