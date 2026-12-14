import { rm } from 'node:fs/promises';

const dir = 'coverage/integration';
await rm(dir, { force: true, recursive: true });
const tests = Bun.spawn(
  [
    process.execPath,
    'test',
    '--tsconfig-override',
    'apps/api/tsconfig.json',
    '--isolate',
    '--timeout',
    '60000',
    '--preload',
    './scripts/integration-coverage.mjs',
    ...Array.from(new Bun.Glob('./tests/*.integration.mjs').scanSync('.')).sort(),
  ],
  { stdout: 'inherit', stderr: 'inherit' },
);
process.exitCode = await tests.exited;
