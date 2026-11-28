import { createHash, randomUUID } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ignored = new Set([
  'node_modules',
  '.next',
  'dist',
  '.git',
  'generated',
  'coverage',
  '.test-cache',
  'test-results',
  'playwright-report',
]);
export const suites = {
  unit: {
    paths: ['apps', 'packages', 'tests/unit', 'vitest.config.ts'],
    command: ['exec', 'vitest', 'run', '--coverage'],
    artifacts: ['coverage/unit'],
  },
  contract: {
    paths: [
      'apps/api',
      'apps/web/messages',
      'packages',
      'tests/contract.test.mjs',
      'tests/cache.test.mjs',
    ],
    command: ['exec', 'node', '--test', 'tests/contract.test.mjs', 'tests/cache.test.mjs'],
    artifacts: [],
  },
  integration: {
    paths: [
      'apps/api',
      'apps/web/public/samples',
      'packages',
      'tests/http.integration.mjs',
      'tests/media.integration.mjs',
      'tests/stock.integration.mjs',
      'tests/manual-sales.integration.mjs',
      'tests/purchases.integration.mjs',
      'tests/related-products.integration.mjs',
      'tests/catalog-pagination.integration.mjs',
      'tests/analytics.integration.mjs',
      'tests/admin-category-pagination.integration.mjs',
    ],
    command: ['test:integration:uncached'],
    artifacts: ['coverage/integration'],
  },
  e2e: {
    paths: ['apps', 'packages', 'tests/e2e', 'playwright.config.ts'],
    command: ['exec', 'playwright', 'test'],
    artifacts: [],
  },
};

async function files(root, path) {
  const absolute = join(root, path);
  const info = await stat(absolute);
  if (info.isFile()) return [path];
  const entries = await readdir(absolute, { withFileTypes: true });
  const children = await Promise.all(
    entries
      .filter((entry) => !ignored.has(entry.name))
      .map((entry) => files(root, join(path, entry.name))),
  );
  return children.flat().sort();
}

export async function fingerprint(root, suite, environment = process.env) {
  const paths = [
    ...suite.paths,
    'package.json',
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    '.node-version',
    'scripts/test-cache.mjs',
  ];
  const hash = createHash('sha256');
  hash.update(
    JSON.stringify({
      command: suite.command,
      artifacts: suite.artifacts,
      node: process.version,
      platform: process.platform,
      arch: process.arch,
    }),
  );
  const inputs = (await Promise.all(paths.map((path) => files(root, path)))).flat().sort();
  for (const path of inputs) {
    hash
      .update(path)
      .update('\0')
      .update(await readFile(join(root, path)))
      .update('\0');
  }
  for (const path of ['.env', 'apps/web/.env']) {
    const contents = await readFile(join(root, path)).catch((error) => {
      if (error.code === 'ENOENT') return '';
      throw error;
    });
    hash.update(path).update(contents);
  }
  for (const key of Object.keys(environment).sort()) {
    if (/^(?:CI$|NODE_|TZ$|DATABASE_|TEST_|API_|MINIO_|JWT_|SEED_)/.test(key)) {
      hash.update(key).update(environment[key]);
    }
  }
  return hash.digest('hex');
}

async function artifactHash(root, artifacts) {
  const hash = createHash('sha256');
  for (const artifact of artifacts) {
    for (const path of await files(root, artifact))
      hash.update(path).update(await readFile(join(root, path)));
  }
  return hash.digest('hex');
}

async function executeCached({ root, name, suite, run, force = false }) {
  const key = await fingerprint(root, suite);
  const destination = join(root, '.test-cache', name, key);
  if (!force) {
    const result = await readFile(join(destination, 'success.json'), 'utf8')
      .then(JSON.parse)
      .catch(() => null);
    if (result?.key === key) {
      const valid = await artifactHash(destination, suite.artifacts)
        .then((hash) => hash === result.artifactHash)
        .catch(() => false);
      if (valid) {
        for (const artifact of suite.artifacts) {
          await rm(join(root, artifact), { recursive: true, force: true });
          await cp(join(destination, artifact), join(root, artifact), { recursive: true });
        }
        console.log(
          '[cache] ' + name + ': resultado y cobertura reutilizados (' + key.slice(0, 12) + ')',
        );
        return { cached: true, key };
      }
    }
  }
  await rm(destination, { recursive: true, force: true });
  const exitCode = await run(suite.command);
  if (exitCode !== 0) throw new Error(name + ' failed with exit code ' + exitCode);
  if ((await fingerprint(root, suite)) !== key)
    throw new Error(
      'Los archivos cambiaron durante la ejecución. El resultado no se guardó en caché.',
    );
  const staging = destination + '-' + randomUUID();
  await mkdir(staging, { recursive: true });
  try {
    for (const artifact of suite.artifacts)
      await cp(join(root, artifact), join(staging, artifact), { recursive: true });
    const result = {
      key,
      completedAt: new Date().toISOString(),
      artifactHash: await artifactHash(staging, suite.artifacts),
    };
    await writeFile(join(staging, 'success.json'), JSON.stringify(result));
    await rm(destination, { recursive: true, force: true });
    await rename(staging, destination);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
  console.log('[cache] ' + name + ': ejecución correcta guardada (' + key.slice(0, 12) + ')');
  return { cached: false, key };
}

export async function runCached(options) {
  const lock = join(options.root, '.test-cache', 'locks', options.name);
  await mkdir(join(options.root, '.test-cache', 'locks'), { recursive: true });
  let acquired = false;
  while (!acquired) {
    try {
      await mkdir(lock);
      acquired = true;
      await writeFile(join(lock, 'owner'), String(process.pid));
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const owner = await readFile(join(lock, 'owner'), 'utf8').catch(() => '');
      if (owner) {
        try {
          process.kill(Number(owner), 0);
        } catch (error) {
          if (error.code !== 'ESRCH') throw error;
          await rm(lock, { recursive: true, force: true });
          continue;
        }
      } else {
        const info = await stat(lock).catch(() => null);
        if (info && Date.now() - info.mtimeMs > 5000) {
          await rm(lock, { recursive: true, force: true });
          continue;
        }
      }
      await new Promise((resolveWait) => setTimeout(resolveWait, 100));
    }
  }
  try {
    return await executeCached(options);
  } finally {
    await rm(lock, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const name = process.argv[2] ?? 'unit';
  const suite = suites[name];
  if (!suite) throw new Error('Unknown test suite: ' + name);
  await runCached({
    root: resolve(fileURLToPath(new URL('..', import.meta.url))),
    name,
    suite,
    force: process.argv.includes('--force'),
    run: (command) =>
      new Promise((resolveExit, reject) => {
        const child = spawn('pnpm', command, { stdio: 'inherit', env: process.env });
        child.on('error', reject);
        child.on('exit', (code, signal) => resolveExit(signal ? 1 : code));
      }),
  });
}
