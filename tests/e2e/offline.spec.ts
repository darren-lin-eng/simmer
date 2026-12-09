import { test as base, expect } from '@playwright/test';

// Service workers on, for this file only. Chromium is the reference here:
// Playwright's WebKit build on Windows does not run service workers reliably.
const test = base.extend({});
test.use({ serviceWorkers: 'allow' });

test('works offline after the first load', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Service worker offline check runs in Chromium');
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/#/');
  await expect(page.getByRole('heading', { level: 1, name: 'Recipes' })).toBeVisible();
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return reg.active?.state;
  });
  // Wait until the precache is complete and the worker controls a fresh load.
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Recipes' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Steamed rice/ })).toBeVisible();
  const fonts = await page.evaluate(async () => {
    const a = await document.fonts.load('16px Newsreader', 'Rice');
    const b = await document.fonts.load('16px "IBM Plex Mono"', '12');
    return [...a, ...b].map((f) => `${f.family} ${f.weight} ${f.status}`);
  });
  expect(fonts).toEqual(['Newsreader 200 800 loaded', 'IBM Plex Mono 400 loaded']);
  await context.setOffline(false);
  expect(errors).toEqual([]);
});

test('Chromium reports the app as installable', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Installability is a Chromium DevTools check');
  await page.goto('/#/');
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.ready.then(() => true)))
    .toBe(true);
  const cdp = await context.newCDPSession(page);
  const { installabilityErrors } = (await cdp.send('Page.getInstallabilityErrors')) as {
    installabilityErrors: { errorId: string }[];
  };
  expect(installabilityErrors).toEqual([]);
  const manifest = (await cdp.send('Page.getAppManifest')) as { errors: unknown[] };
  expect(manifest.errors).toEqual([]);
});
