import { test, expect, openApp } from './fixtures';
import type { Page } from '@playwright/test';

async function createRecipe(page: Page) {
  await openApp(page);
  await page.getByRole('link', { name: 'Add recipe' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'New recipe' })).toBeFocused();
  await page.getByLabel('Title').fill('Crème brûlée test');
  await page.getByLabel('Source').fill('Notebook');
  await page.getByLabel('Servings').fill('2');
  await page.getByLabel('Prep, min').fill('15');
  await page.getByLabel('Cook, min').fill('10');
  await page.getByLabel('Tags').fill('Dessert, quick');
  await page.locator('[id$="-qty"]').first().fill('1 1/2');
  await page.locator('[id$="-unit"]').first().fill('cup');
  await page.getByLabel('Ingredient', { exact: true }).first().fill('double cream');
  await page.getByRole('button', { name: 'Add ingredient' }).click();
  await page.locator('[id$="-qty"]').nth(1).fill('½');
  await page.locator('[id$="-unit"]').nth(1).fill('tsp');
  await page.getByLabel('Ingredient', { exact: true }).nth(1).fill('fine salt');
  await expect(page.locator('[id$="-scaling"]').nth(1)).toHaveValue('sublinear');
  await page.locator('.ed-step textarea').first().fill('Warm the ');
  await page.getByLabel('Insert ingredient').first().selectOption('double cream');
  await expect(page.locator('.ed-step textarea').first()).toHaveValue('Warm the [[double cream]]');
  // Inserting places the caret one frame later; a person types long after that.
  await expect(page.locator('.ed-step textarea').first()).toBeFocused();
  await page.waitForTimeout(50);
  await page.locator('.ed-step textarea').first().press('End');
  await page.locator('.ed-step textarea').first().pressSequentially(' with the salt to 80°C.');
  await page.getByRole('button', { name: 'Add timer' }).first().click();
  await page.getByLabel('Timer label').fill('Warm');
  await page.getByLabel('Min', { exact: true }).fill('5');
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Crème brûlée test' })).toBeVisible();
}

test('create a recipe with references and a timer', async ({ page }) => {
  await createRecipe(page);
  await expect(page.locator('.recipe-meta')).toContainText('prep 15');
  // Metric is the default, so 1½ cups shows as 360 ml and says what it was.
  await expect(page.locator('.ing').first()).toContainText('360');
  await expect(page.locator('.ing').first()).toContainText('written as 1½\u00a0cups');
  await expect(page.locator('.step').first()).toContainText(
    'Warm the double cream with the salt to 80',
  );
  await expect(page.locator('.step').first()).toContainText('Warm 5:00');
});

test('editor rejects ranges and missing titles with clear messages', async ({ page }) => {
  await openApp(page, '#/recipes/new');
  await page.locator('[id$="-qty"]').first().fill('1-2');
  await page.getByLabel('Ingredient', { exact: true }).first().fill('eggs');
  await page.getByRole('button', { name: 'Save recipe' }).click();
  const summary = page.getByRole('alert');
  await expect(summary).toContainText('Give the recipe a title.');
  await expect(summary).toContainText('prep field');
  await expect(page.getByLabel('Title')).toHaveAttribute('aria-invalid', 'true');
});

test('edit, then draft survives a reload and can be discarded', async ({ page }) => {
  await openApp(page, '#/recipes/sample-steamed-rice');
  await page.getByRole('link', { name: 'Edit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Edit recipe' })).toBeFocused();
  await page.getByLabel('Title').fill('Steamed rice, edited');
  // Wait until the autosaved draft is in IndexedDB, then reload as if the app had been closed.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise((r) => {
            const q = indexedDB.open('kitchen-card');
            q.onsuccess = () => {
              const g = q.result
                .transaction('drafts')
                .objectStore('drafts')
                .get('recipe:sample-steamed-rice');
              g.onsuccess = () => {
                r((g.result as { value?: { title?: string } } | undefined)?.value?.title ?? null);
                q.result.close();
              };
            };
          }),
      ),
    )
    .toBe('Steamed rice, edited');
  await page.reload();
  await expect(page.getByLabel('Title')).toHaveValue('Steamed rice, edited');
  await expect(page.getByText(/Unsaved edits from/)).toBeVisible();
  await page.getByRole('button', { name: 'Discard draft' }).click();
  await expect(page.getByLabel('Title')).toHaveValue('Steamed rice');
  await page.getByLabel('Title').fill('Rice for the week');
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Rice for the week' })).toBeVisible();
  await page.getByRole('link', { name: 'Edit' }).click();
  await expect(page.getByText(/Unsaved edits from/)).toHaveCount(0);
});

test('scale, sublinear marker, extreme note and units', async ({ page }) => {
  await openApp(page, '#/recipes/sample-tomato-sauce');
  const tomatoes = page.locator('.ing', { hasText: 'tinned chopped tomatoes' });
  await expect(tomatoes).toContainText('800');
  await page.getByRole('button', { name: 'More servings' }).click();
  await page.getByRole('button', { name: 'More servings' }).click();
  await expect(tomatoes).toContainText('1200');
  await expect(page).toHaveURL(/s=6/);
  for (let i = 0; i < 8; i++) await page.getByRole('button', { name: 'More servings' }).click();
  await expect(page.locator('.stepper output')).toHaveText('14');
  await expect(
    page.getByText('Cooking times and pan size will not scale evenly', { exact: false }),
  ).toBeVisible();
  const salt = page.locator('.ing', { hasText: /^.*salt/ }).first();
  await expect(salt).toContainText('Scaled less than the rest. Taste before adding more.');
  await expect(page.locator('.ing', { hasText: 'bay leaf' })).toContainText('1');
  await page.getByText('US', { exact: true }).click();
  await expect(page.locator('.ing', { hasText: 'tinned chopped tomatoes' })).toContainText('oz');
  await expect(page.locator('.ing', { hasText: 'tinned chopped tomatoes' })).toContainText(
    'written as 2800',
  );
  await expect(page.getByText(/Converted \d+ amounts? to US units/)).toBeVisible();
  // Setting is app-wide and remembered.
  await page.reload();
  await expect(page.locator('.ing', { hasText: 'tinned chopped tomatoes' })).toContainText('oz');
  await page.getByText('Metric', { exact: true }).click();
  // Back returns to the previous scale.
  await page.goto('/#/recipes/sample-tomato-sauce?s=2');
  await expect(tomatoes).toContainText('400');
});

test('search is accent-insensitive and filters live in the URL', async ({ page }) => {
  await createRecipe(page);
  await page.getByRole('link', { name: 'Recipes', exact: true }).first().click();
  // The app moves focus to the new screen's heading one frame after navigation; type after that.
  await expect(page.getByRole('heading', { level: 1, name: 'Recipes' })).toBeFocused();
  await page.getByLabel('Search').fill('creme');
  await expect(page.locator('.recipe-list li')).toHaveCount(1);
  await expect(page.getByText('1 of 4 recipes')).toBeVisible();
  await page.getByLabel('Search').fill('jasmine');
  await expect(page.locator('.recipe-list li')).toHaveCount(0);
  await page.getByLabel('Search').fill('rice');
  await expect(page.locator('.recipe-list li')).toHaveCount(1);
  await page.getByLabel('Search').fill('zzz');
  await expect(page.getByText('Nothing matches “zzz”.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search and filters' }).click();
  await expect(page.locator('.recipe-list li')).toHaveCount(4);
  await page.getByRole('button', { name: 'Filter by tag vegetarian' }).click();
  await expect(page.locator('.recipe-list li')).toHaveCount(2);
  await expect(page).toHaveURL(/tag=vegetarian/);
  await page.getByRole('button', { name: 'Quick, 30 min or less' }).click();
  await expect(page.locator('.recipe-list li')).toHaveCount(1);
  await page.goBack();
  await expect(page.locator('.recipe-list li')).toHaveCount(2);
  await page.getByRole('button', { name: 'Remove tag filter vegetarian' }).click();
  await expect(page.locator('.recipe-list li')).toHaveCount(4);
});

test('delete asks first and names the recipe', async ({ page }) => {
  await openApp(page, '#/recipes/sample-pancakes');
  await page.locator('.danger-zone').getByRole('button', { name: 'Delete recipe' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete “Basic pancake batter”?' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Log');
  await dialog.getByRole('button', { name: 'Keep it' }).click();
  await expect(dialog).toBeHidden();
  await page.locator('.danger-zone').getByRole('button', { name: 'Delete recipe' }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.locator('.danger-zone').getByRole('button', { name: 'Delete recipe' }).click();
  await dialog.getByRole('button', { name: 'Delete recipe' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Recipes' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Basic pancake batter/ })).toHaveCount(0);
});

test('deleting every recipe shows the empty state and samples come back', async ({ page }) => {
  await openApp(page);
  for (const id of ['sample-pancakes', 'sample-tomato-sauce', 'sample-steamed-rice']) {
    await page.goto(`/#/recipes/${id}`);
    await page.locator('.danger-zone').getByRole('button', { name: 'Delete recipe' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete recipe' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Recipes' })).toBeVisible();
  }
  await expect(page.getByText('No recipes yet. Add one, or open a sample.')).toBeVisible();
  await page.getByRole('button', { name: 'Add the three samples' }).click();
  await expect(page.locator('.recipe-list li')).toHaveCount(3);
});
