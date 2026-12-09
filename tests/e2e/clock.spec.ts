import AxeBuilder from '@axe-core/playwright';
import { test, expect, openApp, storedSettings } from './fixtures';
import type { Page } from '@playwright/test';

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

test.use({ userAgent: IPHONE_UA });

test.beforeEach(async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Hand-off logic is browser-independent; checked once');
  // Catch the Shortcut URL instead of leaving the page.
  await page.addInitScript(() => {
    const w = window as unknown as { __opened: string[]; __kcOpenExternal: (u: string) => void };
    w.__opened = [];
    w.__kcOpenExternal = (u) => w.__opened.push(u);
  });
});

const opened = (page: Page) =>
  page.evaluate(() => (window as unknown as { __opened: string[] }).__opened);

async function startTimer(page: Page, min: string) {
  await page.getByLabel('Minutes').fill(min);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
}

test('first timer asks once; "Not now" stays quiet for the visit', async ({ page }) => {
  await openApp(page, '#/timers');
  await startTimer(page, '20');
  const dialog = page.getByRole('dialog', { name: 'Ring on a locked phone too?' });
  await expect(dialog).toBeVisible();
  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  // The in-app timer already started.
  await expect(page.getByRole('article', { name: 'Timer Timer 1' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Not now' }).click();
  await expect(dialog).toBeHidden();
  await startTimer(page, '5');
  await expect(dialog).toBeHidden();
  expect(await opened(page)).toEqual([]);
});

test('confirming the Shortcut starts the Clock timer now and for every later timer', async ({
  page,
}) => {
  await openApp(page, '#/timers');
  await startTimer(page, '20');
  await page.getByRole('button', { name: 'It’s set up, start the Clock timer' }).click();
  expect(await opened(page)).toEqual([
    'shortcuts://run-shortcut?name=Kitchen%20Timer&input=text&text=1200',
  ]);
  await expect
    .poll(() => storedSettings(page))
    .toMatchObject({ shortcutReady: true, clockHandoff: true });
  await page
    .getByRole('group', { name: 'Start a preset timer' })
    .getByRole('button', { name: '5 min', exact: true })
    .click();
  expect((await opened(page)).at(-1)).toBe(
    'shortcuts://run-shortcut?name=Kitchen%20Timer&input=text&text=300',
  );

  // Cooking-mode step timers hand off too.
  await openApp(page, '#/recipes/sample-tomato-sauce/cook?s=4');
  await page.getByRole('button', { name: 'Start cooking' }).click();
  await page.getByRole('button', { name: 'Start 8:00 · soften onion' }).click();
  expect((await opened(page)).at(-1)).toBe(
    'shortcuts://run-shortcut?name=Kitchen%20Timer&input=text&text=480',
  );

  // Settings shows it, and turning it off stops the hand-off.
  await openApp(page, '#/settings');
  await expect(
    page.getByText('Shortcut set up. New timers start a Clock timer too.'),
  ).toBeVisible();
  await page.getByLabel('Also start an iPhone Clock timer for every new timer').uncheck();
  await expect.poll(() => storedSettings(page)).toMatchObject({ clockHandoff: false });
  const before = (await opened(page)).length;
  await openApp(page, '#/timers');
  await startTimer(page, '3');
  expect((await opened(page)).length).toBe(before);
});

test('"Don’t use the Clock" turns it off without opening anything', async ({ page }) => {
  await openApp(page, '#/timers');
  await startTimer(page, '2');
  await page.getByRole('button', { name: 'Don’t use the Clock' }).click();
  await expect.poll(() => storedSettings(page)).toMatchObject({ clockHandoff: false });
  expect(await opened(page)).toEqual([]);
});

test('a renamed shortcut is used, and the test button opens a one-minute timer', async ({
  page,
}) => {
  await openApp(page, '#/settings');
  await page.getByLabel('Shortcut name').fill('Kitchen Clock');
  await page.getByLabel('Shortcut name').press('Tab');
  await expect.poll(() => storedSettings(page)).toMatchObject({ shortcutName: 'Kitchen Clock' });
  await page.getByRole('button', { name: 'Test with a 1-minute Clock timer' }).click();
  expect(await opened(page)).toEqual([
    'shortcuts://run-shortcut?name=Kitchen%20Clock&input=text&text=60',
  ]);
  await page.getByRole('button', { name: 'I’ve made the shortcut' }).click();
  await expect(page.getByText('Shortcut set up.', { exact: false })).toBeVisible();
});
