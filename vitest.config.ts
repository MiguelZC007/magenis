import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const requireWeb = createRequire(new URL('./apps/web/package.json', import.meta.url));

export default defineConfig({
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
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    environment: 'node',
    setupFiles: ['tests/unit/environment.ts'],
    environmentOptions: { jsdom: { pretendToBeVisual: true } },
    coverage: {
      provider: 'v8',
      include: [
        'apps/api/src/**/*.ts',
        'apps/web/src/**/*.{ts,tsx}',
        'packages/api-contract/src/**/*.ts',
      ],
      exclude: ['apps/api/src/generated/**', '**/*.d.ts'],
      reporter: ['text', 'json', 'lcov'],
      reportsDirectory: 'coverage/unit',
    },
  },
});
