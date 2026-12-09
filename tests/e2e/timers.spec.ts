import { test, expect, openApp } from './fixtures';
import type { Page } from '@playwright/test';

async function addTimer(page: Page, label: string, min: string, sec: string) {
  if (label) await page.getByLabel('Label').fill(label);
  await page.getByLabel('Minutes').fill(min);
  await page.getByLabel('Seconds').fill(sec);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
}

const card = (page: Page, label: string) => page.getByRole('article', { name: `Timer ${label}` });

test('empty board, then start, pause, resume and add time', async ({ page }) => {
  await openApp(page, '#/timers');
  await expect(page.getByText('No timers running.')).toBeVisible();
  await addTimer(page, 'Pasta', '10', '');
  const pasta = card(page, 'Pasta');
  await expect(pasta.getByRole('timer')).toHaveText(/^(10:00|9:5\d)$/);
  await pasta.getByRole('button', { name: 'Pause Pasta' }).click();
  await expect(pasta).toContainText('Paused');
  const paused = await pasta.getByRole('timer').textContent();
  await page.waitForTimeout(1200);
  await expect(pasta.getByRole('timer')).toHaveText(paused ?? '');
  await pasta.getByRole('button', { name: 'Resume Pasta' }).click();
  await pasta.getByRole('button', { name: '+5 min to Pasta' }).click();
  await expect(pasta.getByRole('timer')).toHaveText(/^1[45]:\d\d$/);
  // Strip shows it on other screens.
  await page.getByRole('link', { name: 'Recipes', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Running timers' })).toContainText('Pasta');
  await page.getByRole('button', { name: 'Hide' }).click();
  await expect(page.getByRole('region', { name: 'Running timers' })).toContainText('1 timer');
  await page.getByRole('button', { name: 'Show' }).click();
});

test('presets start at once with default labels', async ({ page }) => {
  await openApp(page, '#/timers');
  await page
    .getByRole('group', { name: 'Start a preset timer' })
    .getByRole('button', { name: '5 min', exact: true })
    .click();
  await page
    .getByRole('group', { name: 'Start a preset timer' })
    .getByRole('button', { name: '1 min', exact: true })
    .click();
  await expect(card(page, 'Timer 1')).toBeVisible();
  await expect(card(page, 'Timer 2')).toBeVisible();
  await card(page, 'Timer 1').getByRole('button', { name: 'Delete Timer 1' }).click();
  await page
    .getByRole('group', { name: 'Start a preset timer' })
    .getByRole('button', { name: '1 min', exact: true })
    .click();
  await expect(card(page, 'Timer 1')).toBeVisible();
});

test('rejects 0 seconds and more than 99:59:59', async ({ page }) => {
  await openApp(page, '#/timers');
  await addTimer(page, '', '0', '0');
  await expect(page.getByRole('alert')).toHaveText('Set at least 1 second.');
  await addTimer(page, '', '6000', '0');
  await expect(page.getByRole('alert')).toHaveText('The longest timer is 99:59:59.');
  await addTimer(page, 'Longest', '5999', '59');
  await expect(card(page, 'Longest').getByRole('timer')).toHaveText(/^99:59:5\d$/);
});

test('a short timer finishes, alarms, counts up and stops with one tap', async ({ page }) => {
  await openApp(page, '#/timers');
  await addTimer(page, 'Egg', '0', '2');
  const egg = card(page, 'Egg');
  await expect(egg).toContainText('Done', { timeout: 5000 });
  await expect(page).toHaveTitle('Done: Egg');
  await expect(page.locator('.app')).toHaveClass(/is-flashing/);
  await expect(page.locator('[aria-live="polite"].sr-only')).toHaveText('Timer done: Egg.');
  await expect(egg.getByRole('timer')).toHaveText(/^\+0:0\d over$/);
  await page.waitForTimeout(1100);
  await expect(egg.getByRole('timer')).not.toHaveText('+0:00 over');
  await page.getByRole('button', { name: /^Stop alarm · Egg/ }).click();
  await expect(page.locator('.app')).not.toHaveClass(/is-flashing/);
  await expect(page).toHaveTitle('Timers · Kitchen Card');
  await expect(egg).toContainText('Done');
  await egg.getByRole('button', { name: 'Dismiss Egg' }).click();
  await expect(page.getByText('No timers running.')).toBeVisible();
});

test('two timers finishing in the same tick are both announced', async ({ page }) => {
  await openApp(page, '#/timers');
  await page.clock.install();
  await addTimer(page, 'A', '0', '3');
  await addTimer(page, 'B', '0', '3');
  await page.clock.runFor(3500);
  await expect(card(page, 'A')).toContainText('Done');
  await expect(card(page, 'B')).toContainText('Done');
  await expect(page).toHaveTitle('Done: A, B');
});

test('a running timer survives a reload with the right remaining time', async ({ page }) => {
  await openApp(page, '#/timers');
  await addTimer(page, 'Stock', '2', '0');
  await page.waitForTimeout(1500);
  await page.reload();
  const t = card(page, 'Stock').getByRole('timer');
  await expect(t).toHaveText(/^1:5[5-9]$/);
});

test('a timer that ended while the app was closed shows as done with the true overdue time', async ({
  page,
  context,
}) => {
  await openApp(page, '#/timers');
  await addTimer(page, 'Bread', '0', '1');
  // Let the write land (a person takes far longer than this to leave the app), then close it.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise((r) => {
            const q = indexedDB.open('kitchen-card');
            q.onsuccess = () => {
              const g = q.result.transaction('timers').objectStore('timers').count();
              g.onsuccess = () => {
                r(g.result);
                q.result.close();
              };
            };
          }),
      ),
    )
    .toBe(1);
  await page.close();
  const again = await context.newPage();
  await again.waitForTimeout(3000);
  await again.goto('/#/timers');
  const bread = again.getByRole('article', { name: 'Timer Bread' });
  await expect(bread).toContainText('Done');
  await expect(bread.getByRole('timer')).toHaveText(/^\+0:0[1-4] over$/);
  // Sounded once, not left ringing.
  await expect(again.locator('.app')).not.toHaveClass(/is-flashing/);
});

test('long labels wrap and ten timers stay usable', async ({ page }) => {
  await openApp(page, '#/timers');
  const long = 'Slow-roasted shoulder of lamb with garlic, rosemary and anchovy, second tray';
  await addTimer(page, long, '45', '');
  for (let i = 0; i < 10; i++) {
    await page
      .getByRole('group', { name: 'Start a preset timer' })
      .getByRole('button', { name: '30 min', exact: true })
      .click();
  }
  await expect(page.locator('.board > li')).toHaveCount(11);
  const label = card(page, long).locator('.timer-label');
  await expect(label).toHaveText(long);
  const box = await label.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThan(30);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
  await card(page, 'Timer 10').getByRole('button', { name: 'Pause Timer 10' }).click();
  await expect(card(page, 'Timer 10')).toContainText('Paused');
});

test('clock moved back never shows more than the timer length', async ({ page }) => {
  await openApp(page, '#/timers');
  await page.clock.install();
  await addTimer(page, 'Clock', '1', '0');
  await page.clock.setSystemTime(new Date(Date.now() - 3600_000));
  await page.clock.runFor(500);
  await expect(card(page, 'Clock').getByRole('timer')).toHaveText(/^(1:00|0:5\d)$/);
});
