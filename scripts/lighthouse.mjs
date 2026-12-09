// Runs Lighthouse (mobile) against the built app served by `npm run preview`.
// Uses Playwright's Chromium from node_modules, so no global Chrome is needed.
// Usage: npm run build && npm run preview  (in one terminal), then: npm run lighthouse
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as chromeLauncher from 'chrome-launcher';
import lighthouse from 'lighthouse';

const root = fileURLToPath(new URL('..', import.meta.url));
const browsers = join(root, 'node_modules/playwright-core/.local-browsers');
const dir = readdirSync(browsers).find((d) => /^chromium-\d+$/.test(d));
if (!dir) throw new Error('Run npm run test:e2e:install first.');
const chromePath = join(browsers, dir, 'chrome-win64', 'chrome.exe');

const urls = (process.argv[2] ?? '#/').split(',');
const chrome = await chromeLauncher.launch({ chromePath, chromeFlags: ['--headless=new'] });
mkdirSync(join(root, '.lighthouse'), { recursive: true });
const rows = [];
try {
  for (const hash of urls) {
    const res = await lighthouse(`http://localhost:4173/${hash}`, {
      port: chrome.port,
      output: 'html',
      logLevel: 'error',
      onlyCategories: ['performance', 'accessibility', 'best-practices'],
    });
    const c = res.lhr.categories;
    const score = (k) => Math.round((c[k]?.score ?? 0) * 100);
    rows.push(
      `${hash}  performance ${score('performance')}  accessibility ${score('accessibility')}  best-practices ${score('best-practices')}  CLS ${res.lhr.audits['cumulative-layout-shift'].displayValue}  LCP ${res.lhr.audits['largest-contentful-paint'].displayValue}`,
    );
    const name = hash.replace(/[^a-z0-9]+/gi, '_') || 'root';
    writeFileSync(join(root, '.lighthouse', `${name}.html`), res.report);
  }
} finally {
  await chrome.kill();
}
process.stdout.write(rows.join('\n') + '\n');
