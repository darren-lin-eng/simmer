import { test, expect, openApp } from './fixtures';

// A stress dataset made in the test, never shipped: 500 recipes with tags and ingredients.
function bigBackup() {
  const words = [
    'tomato',
    'lentil',
    'garlic',
    'lemon',
    'rice',
    'bean',
    'onion',
    'ginger',
    'pepper',
    'herb',
  ];
  const tags = ['dinner', 'lunch', 'quick', 'freezes', 'vegetarian', 'side', 'baking', 'soup'];
  const recipes = Array.from({ length: 500 }, (_, i) => ({
    id: `stress-${i}`,
    title: `${words[i % 10]} and ${words[(i * 7) % 10]} number ${i}`,
    servings: 1 + (i % 6),
    prepMin: i % 40,
    cookMin: (i * 3) % 90,
    tags: [tags[i % 8], tags[(i * 5) % 8]],
    ingredients: Array.from({ length: 8 }, (_, k) => ({
      id: `i${k}`,
      qty: k + 1,
      unit: 'g',
      name: `${words[(i + k) % 10]} ${k}`,
      scaling: 'linear',
    })),
    steps: [{ id: 's1', text: 'Cook everything.', timers: [] }],
    notes: [],
    createdAt: i,
    updatedAt: i,
  }));
  return { app: 'kitchen-card', schemaVersion: 1, exportedAt: 1, recipes, log: [], photos: [] };
}

test('500 recipes: list renders and search stays quick', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Timing is measured in one engine');
  await openApp(page, '#/settings');
  await page.getByLabel('Choose a backup file').setInputFiles({
    name: 'stress.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(bigBackup())),
  });
  await page.getByRole('dialog').getByRole('button', { name: 'Replace' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  const t0 = Date.now();
  await openApp(page, '#/');
  await expect(page.locator('.recipe-list li')).toHaveCount(500);
  const renderMs = Date.now() - t0;

  const t1 = Date.now();
  await page.getByLabel('Search').pressSequentially('lemon gin', { delay: 0 });
  await expect(page.getByText(/^\d+ of 500 recipes/)).toBeVisible();
  const searchMs = Date.now() - t1;

  // Generous ceilings for a desktop test runner; they catch a list that stops scaling.
  expect(renderMs).toBeLessThan(2500);
  expect(searchMs).toBeLessThan(2500);
  test.info().annotations.push({
    type: 'timing',
    description: `render ${renderMs} ms, search ${searchMs} ms`,
  });
});
