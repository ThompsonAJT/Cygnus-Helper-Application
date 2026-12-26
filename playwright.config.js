import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 40_000,
  use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } },
  reporter: process.env.CI ? 'github' : 'list',
});
