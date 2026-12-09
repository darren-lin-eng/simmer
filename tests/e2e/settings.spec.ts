import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { test, expect, openApp, setTheme, storedSettings } from './fixtures';
import type { Browser, BrowserContext, Page } from '@playwright/test';

const SAMPLES = ['Basic pancake batter', 'Plain tomato sauce', 'Steamed rice'];

type BackupJson = {
  app: string;
  recipes: { id: string; title: string; updatedAt: number }[];
  log: unknown[];
  photos: unknown[];
};

/** Takes the share sheet away so every browser downloads, as desktop Chromium does. */
async function noShare(target: Page | BrowserContext) {
  await target.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'canShare', {
      value: undefined,
      configurable: true,
    });
    Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true });
  });
}

/** A fresh profile that also fails on console errors, like the main fixture. */
async function cleanPage(browser: Browser, options: Parameters<Browser['newContext']>[0] = {}) {
  const ctx = await browser.newContext(options);
  await noShare(ctx);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, errors };
}

async function recipeTitles(page: Page): Promise<string[]> {
  await openApp(page, '#/');
  const titles = await page
    .locator('.recipe-list .recipe-title')
    .evaluateAll((els) => els.map((el) => (el.firstChild?.textContent ?? '').trim()));
  return titles.sort();
}

async function exportBackup(page: Page): Promise<{ path: string; json: BackupJson }> {
  await openApp(page, '#/settings');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export backup' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^kitchen-card-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const path = await file.path();
  const json = JSON.parse(await readFile(path, 'utf8')) as BackupJson;
  await expect(page.getByRole('status').filter({ hasText: 'Backup downloaded.' })).toBeVisible();
  return { path, json };
}

async function chooseFile(page: Page, name: string, text: string) {
  await page.getByLabel('Choose a backup file').setInputFiles({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(text, 'utf8'),
  });
}

test.beforeEach(async ({ page }) => {
  await noShare(page);
});

test('export downloads every recipe and records the date', async ({ page }) => {
  await openApp(page, '#/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(page).toHaveTitle('Settings · Kitchen Card');
  await expect(page.getByText('Never backed up')).toBeVisible();

  const { json } = await exportBackup(page);
  expect(json.app).toBe('kitchen-card');
  expect(json.recipes.map((r) => r.title).sort()).toEqual(SAMPLES);

  const last = page.locator('.last-backup');
  await expect(last).toContainText(/Last backed up: \d{1,2} [A-Z][a-z]{2,3} \d{4}/);
  await expect(last.locator('time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}T/);
  // The date survives a reload.
  await page.reload();
  await expect(page.locator('.last-backup')).toContainText('Last backed up:');
});

test('a backup imported with Replace into a clean profile has the same recipes', async ({
  page,
  browser,
}) => {
  const { path, json } = await exportBackup(page);
  const exported = json.recipes.map((r) => r.title).sort();

  const other = await cleanPage(browser);
  // Empty the new profile first so Replace has something visible to prove.
  await openApp(other.page, '#/settings');
  await other.page.getByText('Reset everything').click();
  await other.page.getByLabel('Type RESET to confirm').fill('RESET');
  await other.page.getByRole('button', { name: 'Delete everything' }).click();
  await expect(other.page.getByText('No recipes yet. Add one, or open a sample.')).toBeVisible();

  await openApp(other.page, '#/settings');
  await other.page.getByLabel('Choose a backup file').setInputFiles(path);
  const dialog = other.page.getByRole('dialog', { name: 'Import this backup' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('3 recipes, 0 log entries, 0 photos');
  await dialog.getByRole('button', { name: 'Replace' }).click();
  await expect(dialog).toBeHidden();
  await expect(
    other.page.getByRole('status').filter({ hasText: 'Replaced everything' }),
  ).toBeVisible();

  expect(await recipeTitles(other.page)).toEqual(exported);
  expect(other.errors).toEqual([]);
  await other.ctx.close();
});

test('a file that is not a backup shows a message and changes nothing', async ({ page }) => {
  await openApp(page, '#/settings');
  await chooseFile(page, 'shopping.json', 'eggs, milk, flour');
  await expect(page.getByRole('alert')).toContainText('could not be read as JSON');
  await expect(page.getByRole('alert')).toContainText('Nothing was changed.');
  await expect(page.getByRole('dialog')).toBeHidden();

  await chooseFile(page, 'other.json', JSON.stringify({ app: 'something-else', recipes: [] }));
  await expect(page.getByRole('alert')).toContainText('Nothing was changed.');
  await expect(page.getByRole('dialog')).toBeHidden();

  expect(await recipeTitles(page)).toEqual(SAMPLES);
});

test('merge keeps recipes that are only on this phone and adds new ones', async ({ page }) => {
  const { json } = await exportBackup(page);
  // A backup holding one sample plus a recipe this phone has never seen.
  const first = json.recipes[0];
  if (!first) throw new Error('export had no recipes');
  const extra = { ...first, id: 'from-backup', title: 'Lentil soup from the backup' };
  const backup = { ...json, recipes: [first, extra] };

  await chooseFile(page, 'kitchen-card-backup.json', JSON.stringify(backup));
  const dialog = page.getByRole('dialog', { name: 'Import this backup' });
  await expect(dialog).toContainText('2 recipes, 0 log entries, 0 photos');
  await expect(dialog.getByRole('button', { name: 'Merge' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Merge' }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('status').filter({ hasText: 'Merged from the backup' }),
  ).toBeVisible();

  expect(await recipeTitles(page)).toEqual([...SAMPLES, 'Lentil soup from the backup'].sort());
});

test('cancel in the import sheet changes nothing', async ({ page }) => {
  const { json } = await exportBackup(page);
  await chooseFile(page, 'b.json', JSON.stringify({ ...json, recipes: [] }));
  const dialog = page.getByRole('dialog', { name: 'Import this backup' });
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  expect(await recipeTitles(page)).toEqual(SAMPLES);
});

test('theme switches to dark and back to light, and is remembered', async ({ page }) => {
  await openApp(page, '#/settings');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('radio', { name: 'Light', exact: true })).toBeChecked();

  await page.getByRole('radio', { name: 'Dark', exact: true }).check();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect.poll(() => storedSettings(page)).toMatchObject({ theme: 'dark' });
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('radio', { name: 'Dark', exact: true })).toBeChecked();

  await page.getByRole('radio', { name: 'Light', exact: true }).check();
  await expect(html).toHaveAttribute('data-theme', 'light');
});

test('auto theme follows a phone set to dark', async ({ browser }) => {
  const { ctx, page, errors } = await cleanPage(browser, { colorScheme: 'dark' });
  await openApp(page, '#/settings');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.getByRole('radio', { name: /Auto/ }).check();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect.poll(() => storedSettings(page)).toMatchObject({ theme: 'auto' });
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  expect(errors).toEqual([]);
  await ctx.close();
});

test('units and cooking text size are saved', async ({ page }) => {
  await openApp(page, '#/settings');
  await expect(page.getByText('1 cup is 240\u00a0ml.')).toBeVisible();
  await page.getByRole('radio', { name: 'US', exact: true }).check();
  await page.getByRole('radio', { name: 'Large', exact: true }).check();
  await expect.poll(() => storedSettings(page)).toMatchObject({ units: 'us', textSize: 'l' });
  await page.reload();
  await expect(page.getByRole('radio', { name: 'US', exact: true })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Large', exact: true })).toBeChecked();
  await expect(page.getByRole('group', { name: 'Cooking text size' })).toBeVisible();
});

test('settings shows storage, sound, the timer note once and the version', async ({ page }) => {
  await openApp(page, '#/settings');
  await expect(page.getByText('Kept on this phone')).toBeVisible();
  await expect(page.getByText(/Home Screen and opening it regularly/)).toBeVisible();
  await expect(page.getByText(/Sound (on|off)/)).toBeVisible();
  await page.getByRole('button', { name: 'Test sound' }).click();
  await expect(
    page.getByText('Timers keep exact time, but iOS may not play the alarm', { exact: false }),
  ).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'App version' })).toBeVisible();
  await page.locator('.back-link').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Recipes' })).toBeVisible();
});

test('reset needs the word RESET, then empties everything', async ({ page }) => {
  await exportBackup(page);
  await expect(page.locator('.last-backup')).toContainText('Last backed up:');

  const button = page.getByRole('button', { name: 'Delete everything' });
  await expect(button).toBeHidden();
  await page.getByText('Reset everything').click();
  await expect(button).toBeDisabled();
  const input = page.getByLabel('Type RESET to confirm');
  await input.fill('reset');
  await expect(button).toBeDisabled();
  await input.fill('RESET ');
  await expect(button).toBeDisabled();
  await input.fill('RESET');
  await expect(button).toBeEnabled();
  await button.click();

  await expect(page.getByRole('heading', { level: 1, name: 'Recipes' })).toBeVisible();
  await expect(page.getByText('No recipes yet. Add one, or open a sample.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('No recipes yet. Add one, or open a sample.')).toBeVisible();

  await openApp(page, '#/settings');
  await expect(page.getByText('Never backed up')).toBeVisible();
});

for (const theme of ['light', 'dark'] as const) {
  test(`axe: settings in ${theme}`, async ({ page }) => {
    await openApp(page);
    if (theme === 'dark') await setTheme(page, 'dark');
    await page.goto('/#/settings');
    await page.reload();
    await expect(page.locator('main h1')).toBeVisible();
    await page.getByText('Reset everything').click();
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
