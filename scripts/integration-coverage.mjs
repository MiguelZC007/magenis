import { afterAll } from 'bun:test';
import { apiSource, instrumenter } from './api-coverage.mjs';

// Bun's LCOV reporter omits branches. Instrument the TypeScript before Bun strips the types.
Bun.plugin({
  name: 'api-coverage',
  setup(build) {
    build.onLoad({ filter: apiSource }, async ({ path }) => ({
      contents: instrumenter.instrumentSync(await Bun.file(path).text(), path),
      loader: 'ts',
    }));
  },
});

// Each isolated test file has its own global object.
afterAll(async () => {
  await Bun.write(
    `coverage/integration/raw/${crypto.randomUUID()}.json`,
    JSON.stringify(globalThis.__coverage__),
  );
});
