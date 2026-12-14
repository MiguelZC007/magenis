import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fingerprint, runCached } from '../scripts/test-cache.mjs';

test('cache invalidates changed inputs, restores reports and never reuses failures or corrupted artifacts', async () => {
  const root = await mkdtemp(join(tmpdir(), 'magenis-cache-'));
  try {
    await mkdir(join(root, 'scripts'));
    await mkdir(join(root, 'src'));
    for (const name of [
      'package.json',
      'bun.lock',
      'bunfig.toml',
      'tsconfig.json',
      '.bun-version',
      '.node-version',
      'scripts/test-cache.mjs',
      'src/product.ts',
    ])
      await writeFile(join(root, name), name);
    const suite = { paths: ['src'], command: ['test'], artifacts: ['coverage'] };
    let executions = 0;
    const options = {
      root,
      name: 'fixture',
      suite,
      run: async () => {
        executions++;
        await mkdir(join(root, 'coverage'), { recursive: true });
        await writeFile(join(root, 'coverage/lcov.info'), 'real measured report fixture');
        return 0;
      },
    };
    const first = await runCached(options);
    assert.equal(first.cached, false);
    await rm(join(root, 'coverage'), { recursive: true });
    assert.equal((await runCached(options)).cached, true);
    assert.equal(executions, 1);
    assert.equal(
      await readFile(join(root, 'coverage/lcov.info'), 'utf8'),
      'real measured report fixture',
    );
    await writeFile(join(root, 'src/product.ts'), 'modified');
    assert.equal((await runCached(options)).cached, false);
    assert.equal(executions, 2);
    assert.equal((await runCached({ ...options, force: true })).cached, false);
    assert.equal(executions, 3);
    const key = await fingerprint(root, suite);
    await writeFile(join(root, '.test-cache/fixture', key, 'coverage/lcov.info'), 'corrupted');
    assert.equal((await runCached(options)).cached, false);
    await assert.rejects(runCached({ ...options, force: true, run: async () => 1 }), /failed/);
    const previousExecutions = executions;
    const writing = Promise.withResolvers();
    const finish = Promise.withResolvers();
    const writer = runCached({
      ...options,
      force: true,
      run: async () => {
        writing.resolve();
        await finish.promise;
        return options.run();
      },
    });
    await Promise.race([writing.promise, writer]);
    const reader = runCached(options);
    finish.resolve();
    const concurrent = await Promise.all([writer, reader]);
    assert.equal(executions, previousExecutions + 1);
    assert.deepEqual(
      concurrent.map((result) => result.cached),
      [false, true],
    );
    await writeFile(join(root, '.env'), 'TEST_DATABASE_URL=changed');
    assert.notEqual(await fingerprint(root, suite), key);
    assert.notEqual(
      await fingerprint(root, suite, { TZ: 'UTC' }),
      await fingerprint(root, suite, { TZ: 'America/La_Paz' }),
    );
    await assert.rejects(
      runCached({
        ...options,
        force: true,
        run: async () => {
          await writeFile(join(root, 'src/product.ts'), 'changed while executing');
          return 0;
        },
      }),
      /cambiaron/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
