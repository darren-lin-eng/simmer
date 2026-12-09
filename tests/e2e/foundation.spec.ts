import { test, expect, openApp } from './fixtures';

test('first launch shows the sample recipes', async ({ page }) => {
  await openApp(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Recipes' })).toBeVisible();
  for (const t of ['Plain tomato sauce', 'Basic pancake batter', 'Steamed rice']) {
    await expect(page.getByRole('link', { name: new RegExp(t) })).toBeVisible();
  }
  await expect(page).toHaveTitle('Recipes · Kitchen Card');
});

test('opens in light theme even when the browser prefers dark', async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: 'dark' });
  const page = await ctx.newPage();
  await page.goto('/#/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(255, 241, 184)');
  await ctx.close();
});

test('unknown address shows the not-found screen', async ({ page }) => {
  await openApp(page, '#/nowhere/at/all');
  await expect(page.getByRole('heading', { name: 'No recipe at this address' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to Recipes' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Recipes' })).toBeVisible();
});

test('manifest, robots and 404 page are served', async ({ request }) => {
  const m = await (await request.get('/manifest.webmanifest')).json();
  expect(m).toMatchObject({
    name: 'Kitchen Card',
    short_name: 'Kitchen',
    display: 'standalone',
    start_url: '/',
  });
  expect(m.icons.map((i: { sizes: string }) => i.sizes)).toEqual(['192x192', '512x512', '512x512']);
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /');
  const notFound = await (await request.get('/404.html')).text();
  expect(notFound).toContain('No page at this address');
  for (const f of ['/icons/apple-touch-icon.png', '/icons/maskable-512.png', '/favicon.svg']) {
    expect((await request.get(f)).ok(), f).toBe(true);
  }
});
