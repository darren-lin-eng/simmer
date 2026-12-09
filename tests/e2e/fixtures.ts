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
}
