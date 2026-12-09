// Installs Playwright's Chromium and WebKit inside node_modules, not in a global cache.
import { spawnSync } from 'node:child_process';

const r = spawnSync('npx', ['playwright', 'install', 'chromium', 'webkit'], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: '0' },
});
process.exit(r.status ?? 1);
