import { test, expect } from '@playwright/test';

const API = process.env.API_URL || 'http://localhost:4000';
const WEB = process.env.WEB_URL || 'http://localhost:3000';

test.describe('Critical journeys', () => {
  test('API liveness and readiness', async ({ request }) => {
    const live = await request.get(`${API}/health/live`);
    expect(live.ok()).toBeTruthy();
    const ready = await request.get(`${API}/health/ready`);
    expect(ready.ok()).toBeTruthy();
    const body = await ready.json();
    expect(body.ready).toBeTruthy();
  });

  test('homepage loads marketplace branding', async ({ page }) => {
    await page.goto(`${WEB}/en`);
    await expect(page.locator('body')).toBeVisible();
    const content = await page.content();
    expect(content.length).toBeGreaterThan(100);
  });

  test('auth page is reachable', async ({ page }) => {
    await page.goto(`${WEB}/en/auth`);
    await expect(page.locator('body')).toBeVisible();
  });

  test('products listing page loads', async ({ page }) => {
    await page.goto(`${WEB}/en/products`);
    await expect(page.locator('body')).toBeVisible();
  });

  test('Tigrinya locale route loads', async ({ page }) => {
    await page.goto(`${WEB}/ti`);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ti');
  });

  test('unauthenticated payments API returns 401', async ({ request }) => {
    const res = await request.get(`${API}/api/payments/providers`);
    expect(res.status()).toBe(401);
  });
});
