import { test as base, expect, type Page } from '@playwright/test';

/** Every test fails on a console error or an uncaught exception. */
export const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      page.on('pageerror', (e) => errors.push(e.message));
      await use(errors);
      expect(errors, 'console errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function openApp(page: Page, hash = '#/') {
  await page.goto(`/${hash}`);
  await expect(page.locator('main h1')).toBeVisible();
  // Let the route settle: a hash change moves focus to the new heading one frame later.
  await page.waitForTimeout(50);
}

/**
 * Switches the theme the way a person does, through Settings. Setting localStorage alone
 * is not enough: on start-up the app applies the theme stored with its settings.
 */
export async function setTheme(page: Page, theme: 'light' | 'dark') {
  await openApp(page, '#/settings');
  await page.getByRole('radio', { name: theme === 'dark' ? 'Dark' : 'Light', exact: true }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

/** Reads the settings object the app has written to IndexedDB. */
export function storedSettings(page: Page): Promise<Record<string, unknown> | undefined> {
  return page.evaluate(
    () =>
      new Promise<Record<string, unknown> | undefined>((resolve) => {
        const req = indexedDB.open('kitchen-card');
        req.onsuccess = () => {
          const get = req.result.transaction('meta').objectStore('meta').get('settings');
          get.onsuccess = () => {
            resolve((get.result as { value?: Record<string, unknown> } | undefined)?.value);
            req.result.close();
          };
        };
      }),
  );
}
