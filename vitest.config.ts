import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { apiSource, instrumenter } from './scripts/api-coverage.mjs';

const requireWeb = createRequire(new URL('./apps/web/package.json', import.meta.url));
const coverageEnabled = process.argv.includes('--coverage');

export default defineConfig({
  plugins: [
    {
      name: 'api-coverage',
      enforce: 'pre',
      transform(source, path) {
        if (!coverageEnabled || !apiSource.test(path)) return;
        const code = instrumenter.instrumentSync(source, path);
        return { code, map: instrumenter.lastSourceMap() };
      },
    },
  ],
  resolve: {
    alias: {
      ...Object.fromEntries(
        [
          'next-intl/routing',
          'next-intl/navigation',
          'next-intl/middleware',
          'next-intl/server',
          'next-intl',
          'next/image',
          'next/navigation',
          'next/root-params',
          '@mui/material-nextjs/v16-appRouter',
        ].map((name) => [name, requireWeb.resolve(name)]),
      ),
      '@': fileURLToPath(new URL('./apps/web/src', import.meta.url)),
      '@magenis/api-contract': fileURLToPath(
        new URL('./packages/api-contract/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    // A focused test run can cache API modules without Istanbul counters.
    fsModuleCache: !coverageEnabled,
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    environment: 'node',
    setupFiles: ['tests/unit/environment.ts'],
    environmentOptions: { jsdom: { pretendToBeVisual: true } },
    coverage: {
      provider: 'v8',
      // API tests share the pre-transform counters above with bun:test.
      include: ['apps/web/src/**/*.{ts,tsx}', 'packages/api-contract/src/**/*.ts'],
      exclude: ['apps/api/src/generated/**', '**/*.d.ts'],
      reporter: ['text', 'json', 'lcov'],
      reportsDirectory: 'coverage/unit',
    },
  },
});
