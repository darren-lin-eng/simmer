import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, openApp, setTheme } from './fixtures';
import { makePng } from './png';

const PNG = { name: 'rice.png', mimeType: 'image/png', buffer: makePng(64, 48) };

const monthLabel = () =>
  new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(Date.now());

async function logRice(page: Page, withPhoto = true) {
  await openApp(page, '#/recipes/sample-steamed-rice/finish?s=3');
  await expect(page.getByRole('heading', { level: 1, name: /Log this cook/ })).toBeVisible();
  await page.getByLabel('Make again').check();
  await expect(page.locator('.stepper output')).toHaveText('3');
  await page.getByLabel('Note', { exact: true }).fill('Fluffy. Rinse a little longer next time.');
  if (withPhoto) {
    await page.locator('input[type="file"]').setInputFiles(PNG);
    await expect(page.locator('.finish-preview')).toBeVisible();
  }
  await page.getByRole('button', { name: 'Finish and log' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Steamed rice' })).toBeVisible();
  await expect(page).toHaveURL(/#\/log\/[^/]+$/);
}

test('notes: add, pin, edit and delete on a recipe', async ({ page }) => {
  await openApp(page, '#/recipes/sample-steamed-rice');
  const notes = page.locator('.recipe-notes');
  await expect(notes).toContainText('No notes yet.');

  await notes.getByRole('button', { name: 'Add note' }).click();
  await notes.getByLabel('Note', { exact: true }).fill('Used half the salt, still too much');
  await notes.getByRole('button', { name: 'Save note' }).click();
  await expect(notes.locator('.note')).toHaveCount(1);
  await expect(notes.locator('.note time')).toBeVisible();

  await notes.getByRole('button', { name: 'Add note' }).click();
  await notes.getByLabel('Note', { exact: true }).fill('Rinse three times, not two');
  await notes.getByLabel('Pin to step').selectOption({ index: 1 });
  await notes.getByRole('button', { name: 'Save note' }).click();
  await expect(notes.locator('.note')).toHaveCount(2);
  await expect(notes.locator('.note-step')).toHaveText('Step 1');

  await notes.getByRole('button', { name: /^Edit note “Used half/ }).click();
  await notes.getByLabel('Note', { exact: true }).fill('Used a third of the salt. Right now.');
  await notes.getByRole('button', { name: 'Save note' }).click();
  await expect(notes).toContainText('Used a third of the salt. Right now.');
  await expect(notes).not.toContainText('Used half the salt');

  // Notes never change the recipe text.
  await expect(page.locator('.step').first()).toContainText('Rinse the long-grain rice');

  await notes.getByRole('button', { name: /^Delete note “Rinse three/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading')).toContainText('Rinse three times, not two');
  await dialog.getByRole('button', { name: 'Delete note' }).click();
  await expect(notes.locator('.note')).toHaveCount(1);
  await expect(notes.locator('.note-step')).toHaveCount(0);

  await page.reload();
  await expect(page.locator('.recipe-notes .note')).toHaveCount(1);
  await expect(page.locator('.recipe-notes')).toContainText('Used a third of the salt.');
});

test('finish and log with a photo, then history, Keepers and delete', async ({ page }) => {
  await logRice(page);
  await expect(page.locator('.entry-meta')).toContainText('Make again');
  await expect(page.locator('.entry-meta')).toContainText('3 servings');
  await expect(page.locator('.entry-note')).toHaveText('Fluffy. Rinse a little longer next time.');
  const photo = page.getByRole('img', { name: /^Photo of Steamed rice, / });
  await expect(photo).toBeVisible();
  await expect
    .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);

  await page.locator('.nav').getByRole('link', { name: 'Log' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Log' })).toBeVisible();
  const month = page.getByRole('heading', { level: 2, name: new RegExp(monthLabel()) });
  await expect(month).toBeVisible();
  const row = page.locator('.log-row').first();
  await expect(row).toContainText('Steamed rice');
  await expect(row).toContainText('Make again');
  await expect(row).toContainText('3 servings');
  await expect(row).toContainText('Fluffy.');

  await openApp(page, '#/recipes/sample-steamed-rice');
  const history = page.locator('.recipe-history');
  await expect(history).toContainText('Made once');
  await expect(history).toContainText('Make again\u00a01');
  await expect(history).toContainText('Not again\u00a00');

  await openApp(page, '#/');
  await page.getByRole('button', { name: 'Keepers' }).click();
  await expect(page.getByRole('link', { name: /Steamed rice/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /tomato sauce/i })).toHaveCount(0);

  await openApp(page, '#/recipes/sample-steamed-rice');
  await page.locator('.hist-list a').first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Steamed rice' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete entry' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading')).toContainText(
    'Delete the log entry for Steamed rice on',
  );
  await dialog.getByRole('button', { name: 'Delete entry' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Log' })).toBeVisible();
  await expect(
    page.getByText('Nothing logged. Finish cooking a recipe and it appears here.'),
  ).toBeVisible();
});

test('skip goes back to the recipe and logs nothing', async ({ page }) => {
  await openApp(page, '#/recipes/sample-steamed-rice/finish?s=3');
  await page.getByRole('link', { name: 'Skip', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Steamed rice' })).toBeVisible();
  await expect(page).toHaveURL(/#\/recipes\/sample-steamed-rice$/);
  await expect(page.locator('.recipe-history')).toContainText('Never made');
  await openApp(page, '#/log');
  await expect(
    page.getByText('Nothing logged. Finish cooking a recipe and it appears here.'),
  ).toBeVisible();
});

test('a file that is not a photo shows a plain message', async ({ page }) => {
  await openApp(page, '#/recipes/sample-steamed-rice/finish?s=3');
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: 'list.txt', mimeType: 'text/plain', buffer: Buffer.from('rice') });
  await expect(page.getByRole('alert')).toHaveText(
    'This photo could not be read. Try another one.',
  );
  await expect(page.locator('.finish-preview')).toHaveCount(0);
});

test('unknown log entry and unknown recipe show not-found pages', async ({ page }) => {
  await openApp(page, '#/log/nothing-here');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('No log entry at this address');
  await expect(page.getByRole('link', { name: 'Go to the Log' })).toBeVisible();
  await openApp(page, '#/recipes/nothing-here/finish?s=2');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('No recipe at this address');
});

for (const theme of ['light', 'dark'] as const) {
  test(`axe: log and a log entry in ${theme}`, async ({ page }) => {
    await logRice(page);
    const entryUrl = page.url();
    if (theme === 'dark') await setTheme(page, 'dark');
    for (const url of ['/#/log', entryUrl]) {
      await page.goto(url);
      await page.reload();
      await expect(page.locator('main h1')).toBeVisible();
      if (url === entryUrl) await expect(page.locator('img.entry-photo')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
        .analyze();
      expect(
        results.violations.map(
          (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
        ),
      ).toEqual([]);
    }
  });
}
