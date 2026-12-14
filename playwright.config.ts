import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { defineConfig, type PlaywrightTestConfig } from '@playwright/test';
import { testDatabaseUrl } from './tests/e2e/environment';

if (existsSync('.env')) process.loadEnvFile('.env');
const ci = Boolean(process.env.CI);
const snapshot = !ci && existsSync('.e2e-seed');
const storage: PlaywrightTestConfig['webServer'] = [];
if (snapshot) {
  if (!existsSync('.e2e-seed/snapshot.json')) throw Error('La semilla E2E local está incompleta.');
  // El proceso principal y los workers deben usar las mismas credenciales temporales.
  process.env.E2E_STORAGE_PASSWORD ??= randomUUID();
  const password = process.env.E2E_STORAGE_PASSWORD;
  process.env.TEST_DATABASE_URL = `postgresql://postgres:${password}@127.0.0.1:54321/magenis_e2e`;
  process.env.MINIO_ENDPOINT = 'http://127.0.0.1:9012';
  process.env.MINIO_BUCKET = 'magenis-e2e';
  process.env.MINIO_REGION = 'us-east-1';
  process.env.MINIO_ACCESS_KEY = 'magenis-e2e';
  process.env.MINIO_SECRET_KEY = password;
  process.env.JWT_SECRET = randomUUID();
  const gracefulShutdown = { signal: 'SIGTERM', timeout: 10000 } as const;
  storage.push(
    {
      command:
        'exec docker run --rm -p 127.0.0.1:54321:5432 -e POSTGRES_PASSWORD -e POSTGRES_DB=magenis_e2e postgres:18.6',
      env: { POSTGRES_PASSWORD: password },
      port: 54321,
      gracefulShutdown,
    },
    {
      command:
        'exec docker run --rm --pull=never -p 127.0.0.1:9012:9000 -e MINIO_ROOT_USER -e MINIO_ROOT_PASSWORD docker-personal-minio server /data',
      env: { MINIO_ROOT_USER: process.env.MINIO_ACCESS_KEY, MINIO_ROOT_PASSWORD: password },
      url: `${process.env.MINIO_ENDPOINT}/minio/health/ready`,
      gracefulShutdown,
    },
  );
}
const testDatabase = testDatabaseUrl();
const startApi = snapshot
  ? 'node tests/e2e/snapshot-api.mjs'
  : 'pnpm --filter @magenis/api seed && pnpm --filter @magenis/api start';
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
    ...storage,
    {
      command: `pnpm --filter @magenis/api db:deploy && ${startApi}`,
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
