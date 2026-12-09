import AxeBuilder from '@axe-core/playwright';
import { test, expect, openApp, setTheme, storedSettings } from './fixtures';
import type { Page } from '@playwright/test';

const ID = 'sample-tomato-sauce';
const TITLE = 'Plain tomato sauce';

async function startCooking(page: Page, servings: number) {
  await openApp(page, `#/recipes/${ID}`);
  await page.getByRole('link', { name: 'Cook this' }).click();
  await expect(page).toHaveURL(new RegExp(`#/recipes/${ID}/cook\\?s=4$`));
  await expect(page.getByRole('heading', { level: 2, name: 'Choose servings' })).toBeVisible();
  const stepper = page.locator('.stepper output');
  await expect(stepper).toHaveText('4');
  for (let n = 4; n < servings; n++)
    await page.getByRole('button', { name: 'More servings' }).click();
  for (let n = 4; n > servings; n--)
    await page.getByRole('button', { name: 'Fewer servings' }).click();
  await expect(stepper).toHaveText(String(servings));
  await page.getByRole('button', { name: 'Start cooking' }).click();
  await expect(page.locator('.cook-count')).toHaveText('Step 1 of 5');
}

const stepIngs = (page: Page) => page.locator('.cook-ings .ing');

test('cook a recipe step by step with scaled ingredients, a timer, resume and finish', async ({
  page,
}) => {
  await startCooking(page, 8);
  await expect(page.locator('main h1')).toHaveText(TITLE);
  await expect(page.locator('.cook-text')).toBeFocused();
  await expect(page.locator('.cook-num')).toHaveText('1');

  // Step 1 uses the oil and the onion only, doubled.
  await expect(stepIngs(page)).toHaveCount(2);
  await expect(stepIngs(page).nth(0)).toContainText('4');
  await expect(stepIngs(page).nth(0)).toContainText('olive oil');
  await expect(stepIngs(page).nth(1)).toContainText('2');
  await expect(stepIngs(page).nth(1)).toContainText('onion');
  await expect(page.getByRole('button', { name: 'Start 8:00 · soften onion' })).toBeVisible();

  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('.cook-count')).toHaveText('Step 2 of 5');
  await expect(page.locator('.cook-text')).toBeFocused();
  await expect(stepIngs(page)).toHaveCount(1);
  await expect(stepIngs(page).first()).toContainText('4');
  await expect(stepIngs(page).first()).toContainText('garlic');

  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.locator('.cook-count')).toHaveText('Step 1 of 5');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('.cook-count')).toHaveText('Step 3 of 5');
  await expect(page.locator('.cook-ings')).toContainText('tinned chopped tomatoes');
  await expect(page.locator('.cook-ings')).toContainText('bay leaf');

  // Step 4 references nothing, so no ingredients show.
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('.cook-count')).toHaveText('Step 4 of 5');
  await expect(page.locator('.cook-ings')).toHaveCount(0);

  // The full list is one tap away.
  await page.getByRole('button', { name: 'All ingredients' }).click();
  const dialog = page.getByRole('dialog', { name: 'All ingredients' });
  await expect(dialog.locator('.ing')).toHaveCount(8);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();

  // Start the step timer: its countdown replaces the button and shows in the strip.
  await page.getByRole('button', { name: 'Start 25:00 · simmer' }).click();
  const card = page.getByRole('article', { name: `Timer ${TITLE} · Simmer` });
  await expect(card.getByRole('timer')).toHaveText(/^(25:00|24:5\d)$/);
  await expect(page.getByRole('button', { name: 'Start 25:00 · simmer' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Running timers' })).toContainText(
    `${TITLE} · Simmer`,
  );
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(card.getByRole('timer')).toBeVisible();

  // Exit is one tap and coming back resumes at the same step and servings.
  await page.getByRole('link', { name: 'Exit' }).click();
  await expect(page).toHaveURL(new RegExp(`#/recipes/${ID}\\?s=8$`));
  await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();
  await page.getByRole('link', { name: 'Cook this' }).click();
  await expect(page.locator('.cook-count')).toHaveText('Step 4 of 5');
  await expect(page.getByRole('button', { name: 'Start from step 1' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Choose servings' })).toHaveCount(0);

  // Last step finishes and logs.
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('.cook-count')).toHaveText('Step 5 of 5');
  await page.getByRole('button', { name: 'Finish and log' }).click();
  await expect(page).toHaveURL(new RegExp(`#/recipes/${ID}/finish\\?s=8$`));

  // Finishing clears the saved position, so the next visit asks for servings again.
  const saved = () =>
    page.evaluate(
      () =>
        new Promise((r) => {
          const q = indexedDB.open('kitchen-card');
          q.onsuccess = () => {
            const g = q.result
              .transaction('meta')
              .objectStore('meta')
              .get('cook:sample-tomato-sauce');
            g.onsuccess = () => {
              r(g.result ?? null);
              q.result.close();
            };
          };
        }),
    );
  await page.waitForTimeout(400);
  expect(await saved()).toBeNull();
  await page.goto(`/#/recipes/${ID}/cook?s=4`);
  await expect(page.getByRole('heading', { level: 2, name: 'Choose servings' })).toBeVisible();
});

test('start from step 1 after resuming', async ({ page }) => {
  await startCooking(page, 4);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('.cook-count')).toHaveText('Step 2 of 5');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('.cook-count')).toHaveText('Step 3 of 5');
  await page.waitForTimeout(300);
  await page.reload();
  await expect(page.locator('.cook-count')).toHaveText('Step 3 of 5');
  await page.getByRole('button', { name: 'Start from step 1' }).click();
  await expect(page.locator('.cook-count')).toHaveText('Step 1 of 5');
  await expect(page.getByRole('button', { name: 'Start from step 1' })).toHaveCount(0);
});

test('arrow keys move between steps', async ({ page }) => {
  await startCooking(page, 4);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.cook-count')).toHaveText('Step 2 of 5');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.cook-count')).toHaveText('Step 3 of 5');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.cook-count')).toHaveText('Step 2 of 5');
});

test('text size control changes the step text size and is remembered', async ({ page }) => {
  await startCooking(page, 4);
  const size = () =>
    page.locator('.cook-text').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const medium = await size();
  await page.getByRole('radio', { name: 'Large' }).check();
  await expect.poll(size).toBeGreaterThan(medium);
  const large = await size();
  await page.getByRole('radio', { name: 'Small' }).check();
  await expect.poll(size).toBeLessThan(medium);
  await page.getByRole('radio', { name: 'Large' }).check();
  await expect.poll(size).toBe(large);
  await expect.poll(() => storedSettings(page)).toMatchObject({ textSize: 'l' });
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Large' })).toBeChecked();
});

test('extreme scale shows the timing line', async ({ page }) => {
  await startCooking(page, 1);
  await expect(
    page.getByText('Cooking times may not match the new amount. Step timers are unchanged.'),
  ).toBeVisible();
});

test('unknown recipe shows not found', async ({ page }) => {
  await openApp(page, '#/recipes/nope/cook');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('No recipe at this address');
});

for (const theme of ['light', 'dark'] as const) {
  test(`axe: cook screen in ${theme}`, async ({ page }) => {
    if (theme === 'dark') {
      await setTheme(page, 'dark');
    }
    await startCooking(page, 4);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await page.getByRole('button', { name: 'Start 8:00 · soften onion' }).click();
    await expect(page.locator('.cook-timers [role="timer"]')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const check = async () => {
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
        .analyze();
      expect(
        results.violations.map(
          (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
        ),
      ).toEqual([]);
    };
    await check();
    // The servings chooser as well.
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Choose servings' })).toBeVisible();
    await check();
  });
}
