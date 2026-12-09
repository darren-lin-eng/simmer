import AxeBuilder from '@axe-core/playwright';
import { test, expect, openApp, setTheme } from './fixtures';

const routes = [
  '#/',
  '#/recipes/sample-tomato-sauce',
  '#/recipes/sample-tomato-sauce/edit',
  '#/recipes/new',
  '#/nowhere',
  '#/timers',
  '#/log',
  '#/settings',
];

for (const theme of ['light', 'dark'] as const) {
  for (const route of routes) {
    test(`axe: ${route} in ${theme}`, async ({ page }) => {
      await openApp(page);
      if (theme === 'dark') {
        await setTheme(page, 'dark');
      }
      await page.goto(`/${route}`);
      await page.reload();
      await expect(page.locator('main h1')).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await page.evaluate(() => document.fonts.ready);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
        .analyze();
      expect(
        results.violations.map(
          (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
        ),
      ).toEqual([]);
    });
  }
}
