// Screenshot helper for design review: node tests/e2e/shoot.mjs <hash> <name> [width] [theme]
process.env.PLAYWRIGHT_BROWSERS_PATH ??= '0';
const { chromium, webkit } = await import('@playwright/test');
process.env.PLAYWRIGHT_BROWSERS_PATH ??= '0';
const [
  ,
  ,
  hash = '#/',
  name = 'shot',
  width = '390',
  theme = 'light',
  engine = 'chromium',
  full = 'full',
] = process.argv;
const b = await (engine === 'webkit' ? webkit : chromium).launch();
const ctx = await b.newContext({
  viewport: { width: Number(width), height: 844 },
  deviceScaleFactor: 1,
});
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:4173/#/');
await page.waitForSelector('main h1');
if (theme === 'dark') {
  await page.evaluate(() => localStorage.setItem('kc-theme', 'dark'));
}
await page.goto('http://localhost:4173/' + hash);
await page.reload();
await page.waitForSelector('main h1');
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
await page.screenshot({ path: `tests/e2e/shots/${name}.png`, fullPage: full === 'full' });
if (errors.length) process.stdout.write('ERRORS: ' + errors.join('\n') + '\n');
await b.close();
