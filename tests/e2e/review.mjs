// Full-app screenshot review: every route at 320, 390, 768 and 1280 px in light and dark.
// Run with `npm run preview` going: node tests/e2e/review.mjs [widths] [themes]
process.env.PLAYWRIGHT_BROWSERS_PATH ??= '0';
const { chromium } = await import('@playwright/test');
import { mkdirSync } from 'node:fs';

const widths = (process.argv[2] ?? '320,390,768,1280').split(',').map(Number);
const themes = (process.argv[3] ?? 'light,dark').split(',');
const routes = [
  ['index', '#/'],
  ['recipe', '#/recipes/sample-tomato-sauce?s=8'],
  ['editor', '#/recipes/sample-pancakes/edit'],
  ['timers', '#/timers'],
  ['cook', '#/recipes/sample-tomato-sauce/cook?s=4'],
  ['log', '#/log'],
  ['finish', '#/recipes/sample-pancakes/finish?s=4'],
  ['settings', '#/settings'],
  ['notfound', '#/nope'],
];
mkdirSync('tests/e2e/shots/review', { recursive: true });
const browser = await chromium.launch();
const problems = [];
for (const theme of themes) {
  for (const width of widths) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await ctx.newPage();
    page.on(
      'console',
      (m) => m.type() === 'error' && problems.push(`${theme} ${width}: ${m.text()}`),
    );
    await page.goto('http://localhost:4173/#/');
    await page.waitForSelector('main h1');
    await page.goto('http://localhost:4173/#/settings');
    await page
      .getByRole('radio', { name: theme === 'dark' ? 'Dark' : 'Light', exact: true })
      .check();
    await page.waitForTimeout(200);
    // A couple of timers so the strip and board have content.
    await page.goto('http://localhost:4173/#/timers');
    await page.reload();
    await page.waitForSelector('main h1');
    if (!(await page.locator('.board li').count())) {
      await page.getByLabel('Label').fill('Rice');
      await page.getByLabel('Minutes').fill('12');
      await page.getByRole('button', { name: 'Start', exact: true }).click();
      await page.getByLabel('Label').fill('Slow-roasted shoulder of lamb, second tray');
      await page.getByLabel('Minutes').fill('95');
      await page.getByRole('button', { name: 'Start', exact: true }).click();
    }
    for (const [name, hash] of routes) {
      await page.goto(`http://localhost:4173/${hash}`);
      await page.waitForSelector('main h1');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      if (overflow > 0)
        problems.push(`${theme} ${width} ${name}: horizontal overflow ${overflow}px`);
      await page.screenshot({
        path: `tests/e2e/shots/review/${name}-${width}-${theme}.png`,
        fullPage: true,
      });
    }
    await ctx.close();
  }
}
await browser.close();
process.stdout.write(
  problems.length ? problems.join('\n') + '\n' : 'no overflow, no console errors\n',
);
