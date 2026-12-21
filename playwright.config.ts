import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 40_000,
  fullyParallel: true,
  workers: 3,
  reporter: 'list',
  webServer: {
    command: 'node test-page/server.mjs',
    url: 'http://localhost:4599',
    reuseExistingServer: true,
  },
});
