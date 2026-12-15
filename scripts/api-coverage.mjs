import { createInstrumenter } from 'istanbul-lib-instrument';

// Instrument the original TypeScript in both runners so a branch has the same
// source range in a unit test and in a Bun integration test.
export const apiSource = /\/apps\/api\/src\/(?!generated\/).*\.ts$/;
export const instrumenter = createInstrumenter({
  esModules: true,
  parserPlugins: ['typescript', 'decorators-legacy'],
  produceSourceMap: true,
});
