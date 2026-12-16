import { defineConfig } from '@playwright/test';

const port = Number(process.env.WOMENOVA_E2E_PORT ?? 4326);

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/setup.ts',
  timeout: 90000,
  workers: 1,
  retries: 0,
  use: { baseURL: 'http://127.0.0.1:' + port, actionTimeout: 20000, navigationTimeout: 25000, screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  projects: [
    { name: 'chrome', use: { browserName: 'chromium', channel: 'chrome' } },
    { name: 'edge', use: { browserName: 'chromium', channel: 'msedge' } },
  ],
});
