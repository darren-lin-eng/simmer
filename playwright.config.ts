import { defineConfig, devices } from '@playwright/test';

// Browsers live in node_modules (see scripts/install-browsers.mjs), not a global cache.
process.env.PLAYWRIGHT_BROWSERS_PATH ??= '0';

const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 };

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  // One retry on CI only, for the occasional timing flake on shared machines. Locally, none.
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
    serviceWorkers: 'block',
  },
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], ...phone, isMobile: false } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], ...phone, isMobile: false } },
    {
      name: 'tablet',
      use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } },
      testMatch: /(recipes|cook|a11y|screens)\.spec\.ts/,
    },
  ],
});
