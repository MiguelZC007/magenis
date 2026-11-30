import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
import { testDatabaseUrl } from './tests/e2e/environment';
if (existsSync('.env')) process.loadEnvFile('.env');
const testDatabase = testDatabaseUrl();
const ci = Boolean(process.env.CI);
const baseURL = 'http://localhost:3411';
const apiOrigin = 'http://127.0.0.1:4311';
process.env.TEST_WEB_ORIGIN = baseURL;
process.env.TEST_ADMIN_EMAIL ??= 'e2e-admin@magenis.test';
process.env.TEST_ADMIN_PASSWORD ??= process.env.SEED_ADMIN_PASSWORD;
if (!process.env.TEST_ADMIN_PASSWORD)
  throw Error('Set TEST_ADMIN_PASSWORD for the test administrator.');
export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  timeout: 60_000,
  globalTimeout: 12 * 60_000,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  failOnFlakyTests: true,
  reporter: [[ci ? 'github' : 'list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    locale: 'en-US',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command:
        'pnpm --filter @magenis/api db:deploy && pnpm --filter @magenis/api seed && pnpm --filter @magenis/api start',
      url: apiOrigin + '/api/products',
      env: {
        DATABASE_URL: testDatabase,
        API_PORT: '4311',
        SEED_ADMIN_EMAIL: process.env.TEST_ADMIN_EMAIL,
        SEED_ADMIN_PASSWORD: process.env.TEST_ADMIN_PASSWORD,
      },
      reuseExistingServer: false,
    },
    {
      command: 'pnpm --filter @magenis/web exec next start --hostname localhost --port 3411',
      url: baseURL + '/robots.txt',
      env: { API_ORIGIN: apiOrigin, SITE_ORIGIN: baseURL },
      reuseExistingServer: false,
      timeout: 120000,
    },
  ],
});
