import { readFileSync } from 'node:fs';
import { test, expect, openApp } from './fixtures';
import { makePng } from './png';

test('export, then import into an empty profile, reproduces recipes, notes, log and photo', async ({
  page,
  browser,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Download handling is checked in Chromium');
  // Make some data: a note, a log entry with a photo.
  await openApp(page, '#/recipes/sample-steamed-rice');
  await page.getByRole('button', { name: 'Add note' }).click();
  await page.getByLabel('Note', { exact: true }).fill('Use the small pan.');
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.locator('li.note', { hasText: 'Use the small pan.' })).toBeVisible();
  await openApp(page, '#/recipes/sample-steamed-rice/finish?s=3');
  await page.getByLabel('Make again').check();
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: 'rice.png', mimeType: 'image/png', buffer: makePng(64, 48) });
  await expect(page.locator('.finish-preview')).toBeVisible();
  await page.getByRole('button', { name: 'Finish and log' }).click();
  await expect(page).toHaveURL(/#\/log\/[^/]+$/);
  const photoA = await page
    .locator('main img')
    .evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]);

  // Export.
  await openApp(page, '#/settings');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export backup' }).click(),
  ]);
  const file = await download.path();
  const json = JSON.parse(readFileSync(file, 'utf8'));
  expect(json.photos).toHaveLength(1);

  // Import into a brand-new profile and compare.
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const other = await ctx.newPage();
  const errors: string[] = [];
  other.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await openApp(other, '#/settings');
  await other.getByLabel('Choose a backup file').setInputFiles(file);
  await other.getByRole('dialog').getByRole('button', { name: 'Replace' }).click();
  await expect(other.getByRole('dialog')).toBeHidden();

  await openApp(other, '#/recipes/sample-steamed-rice');
  await expect(other.locator('li.note', { hasText: 'Use the small pan.' })).toBeVisible();
  await expect(other.locator('.recipe-history')).toContainText('Made once');
  await openApp(other, '#/log');
  await other.locator('main a', { hasText: 'Steamed rice' }).first().click();
  const img = other.locator('main img');
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  expect(await img.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual(
    photoA,
  );
  expect(errors).toEqual([]);
  await ctx.close();
});
