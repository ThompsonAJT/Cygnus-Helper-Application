import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 40_000,
  use: {
    browserName: 'chromium',
    viewport: { width: 1280, height: 800 },
    // served over http so localStorage behaves like it does for real users (see scripts/serve.mjs)
    baseURL: 'http://localhost:4173',
  },
  webServer: {
    command: 'node scripts/serve.mjs',
    url: 'http://localhost:4173/lie-detector-alarm.html',
    reuseExistingServer: !process.env.CI,
  },
  reporter: process.env.CI ? 'github' : 'list',
});
