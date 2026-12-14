import { afterEach, test } from 'bun:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const source = new URL('../', import.meta.url);
const gate = [
  'biome lint --diagnostic-level=warn --error-on-warnings',
  'build contract',
  'build api',
  'build web',
  'knip',
  'biome check --enforce-assist=false --diagnostic-level=warn --error-on-warnings --linter-enabled=false',
];
const sonar = ['test contract', 'test unit', 'test integration', 'coverage', 'sonar'];
const check = 'biome check --enforce-assist=false --diagnostic-level=warn --error-on-warnings';

const directories = [];
afterEach(() => {
  for (const directory of directories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

function fixture() {
  const cwd = mkdtempSync(join(tmpdir(), 'magenis-quality-'));
  directories.push(cwd);
  function write(file, contents, mode) {
    const path = join(cwd, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents, { mode });
  }
  for (const file of [
    'package.json',
    '.githooks/pre-commit',
    'scripts/sonar-scan.mjs',
    'scripts/install-git-hooks.mjs',
  ]) {
    const from = new URL(file, source);
    if (!existsSync(from)) continue; // Absent implementation must fail through the public command.
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    copyFileSync(from, join(cwd, file));
  }
  write('tsconfig.json', '{"files":["sample.ts"]}');
  write('sample.ts', 'const sample: number = 42;');
  for (const [path, name] of [
    ['apps/api', 'api'],
    ['apps/web', 'web'],
    ['packages/api-contract', 'contract'],
  ]) {
    write(
      `${path}/package.json`,
      JSON.stringify({
        name: `@magenis/${name === 'contract' ? 'api-contract' : name}`,
        scripts: { build: `leaf build ${name}` },
      }),
    );
  }
  for (const bin of ['biome', 'knip', 'playwright', 'leaf']) {
    const prefix = bin === 'leaf' ? '' : `${bin} `;
    write(
      `node_modules/.bin/${bin}`,
      `#!/bin/sh\nline="${prefix}$*"\nif [ "$FAIL_LEAF" = "$line" ]; then\n  echo "failed: $line" >&2\n  exit 42\nfi\nprintf '%s\\n' "\${line% }"\n`,
      0o755,
    );
  }
  write(
    'scripts/test-cache.mjs',
    `import { mkdirSync, writeFileSync } from 'node:fs';
const suite = process.argv[2];
console.log('test ' + suite);
if (suite !== 'contract') {
  mkdirSync('coverage/' + suite, { recursive: true });
  writeFileSync('coverage/' + suite + '/lcov.info', '');
}
`,
  );
  write(
    'scripts/coverage.mjs',
    `import { mkdirSync, writeFileSync, accessSync } from 'node:fs';
accessSync('coverage/unit/lcov.info');
accessSync('coverage/integration/lcov.info');
mkdirSync('coverage/combined', { recursive: true });
writeFileSync('coverage/combined/lcov.info', '');
console.log('coverage');`,
  );
  write(
    'node_modules/.bin/docker',
    `#!/bin/sh\ncase " $* " in\n  *" -e SONAR_TOKEN -e SONAR_HOST_URL "*" -Dsonar.qualitygate.wait=true ") ;;\n  *) exit 43 ;;\nesac\ntest "$SONAR_HOST_URL" = http://127.0.0.1:9004 || exit 44\necho sonar\n`,
    0o755,
  );
  write('.env', '');
  const env = {
    PATH: process.env.PATH,
    HOME: cwd,
    XDG_CONFIG_HOME: cwd,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    SONAR_TOKEN: 'fixture-sonar-token',
  };
  return {
    cwd,
    run: (command, args, extraEnv) => {
      const result = spawnSync(command, args, {
        cwd,
        env: { ...env, ...extraEnv },
        encoding: 'utf8',
        timeout: 15_000,
      });
      assert.ifError(result.error);
      const stderr = result.stderr.replace(
        /^(\$ .*|✓ No type errors .*|error: script .* exited with code \d+)\n/gm,
        '',
      );
      return { code: result.status, stdout: result.stdout, stderr };
    },
  };
}

function succeeded(result, lines = []) {
  assert.deepEqual(result, {
    code: 0,
    stdout: lines.length ? `${lines.join('\n')}\n` : '',
    stderr: '',
  });
}

test('S1: Knip is pinned to an exact development dependency', () => {
  const pkg = JSON.parse(readFileSync(new URL('package.json', source), 'utf8'));
  assert.match(pkg.devDependencies.knip ?? '', /^\d+\.\d+\.\d+$/);
});

test('S2: quality runs the local steps in order without tests, Sonar or Playwright', () => {
  const { cwd, run } = fixture();
  succeeded(run('bun', ['run', 'quality']), gate);
  const failedLint = run('bun', ['run', 'quality'], { FAIL_LEAF: gate[0] });
  assert.deepEqual(failedLint, { code: 42, stdout: '', stderr: `failed: ${gate[0]}\n` });
  writeFileSync(join(cwd, 'sample.ts'), 'const sample: number = "wrong";');
  const failedTypes = run('bun', ['run', 'quality']);
  assert.notEqual(failedTypes.code, 0);
  assert.match(failedTypes.stdout + failedTypes.stderr, /TS2322/);
  assert.doesNotMatch(failedTypes.stdout, /knip/);
});

test('S3: quality:sonar retains the contract tests and both coverage inputs before scanning', () => {
  const { run } = fixture();
  succeeded(run('bun', ['run', 'quality:sonar']), [...gate, ...sonar]);
});

test('S4: quality:full adds Playwright after Sonar', () => {
  const { run } = fixture();
  succeeded(run('bun', ['run', 'quality:full']), [...gate, ...sonar, 'playwright test']);
});

test('biome:check still uses both Biome lint and formatting', () => {
  const { run } = fixture();
  succeeded(run('bun', ['run', 'biome:check']), [check]);
});

function gitFixture() {
  const { cwd, run } = fixture();
  succeeded(run('git', ['init', '--quiet', '--template=']));
  const hooks = join(cwd, '.git/hooks');
  mkdirSync(hooks);
  const sibling = join(hooks, 'pre-push');
  writeFileSync(sibling, 'existing pre-push\n', { mode: 0o755 });
  return { cwd, run, sibling, hook: join(hooks, 'pre-commit') };
}

test('S2: hook installation is opt-in, idempotent and delegates to the same fail-fast gate', () => {
  const { cwd, run, hook, sibling } = gitFixture();
  assert.equal(existsSync(hook), false);
  succeeded(run('bun', ['run', 'hooks:install']), ['Installed pre-commit hook.']);
  const wrapper = readFileSync(join(cwd, '.githooks/pre-commit'), 'utf8');
  assert.equal(readFileSync(hook, 'utf8'), wrapper);
  assert.notEqual(lstatSync(hook).mode & 0o100, 0);
  chmodSync(hook, 0o644);
  succeeded(run('bun', ['run', 'hooks:install']), ['Pre-commit hook is already installed.']);
  assert.equal(readFileSync(hook, 'utf8'), wrapper);
  assert.notEqual(lstatSync(hook).mode & 0o100, 0);
  assert.equal(readFileSync(sibling, 'utf8'), 'existing pre-push\n');
  assert.deepEqual(run('git', ['hook', 'run', 'pre-commit']), {
    code: 0,
    stdout: '',
    stderr: `${gate.join('\n')}\n`,
  });
  const failed = run('git', ['hook', 'run', 'pre-commit'], { FAIL_LEAF: gate[0] });
  assert.deepEqual(failed, { code: 42, stdout: '', stderr: `failed: ${gate[0]}\n` });
});

test('only the previous repository hook can be upgraded in place', () => {
  const { run, hook, cwd } = gitFixture();
  writeFileSync(hook, '#!/bin/sh\nexec pnpm quality\n');
  succeeded(run('bun', ['run', 'hooks:install']), ['Installed pre-commit hook.']);
  assert.equal(readFileSync(hook, 'utf8'), readFileSync(join(cwd, '.githooks/pre-commit'), 'utf8'));
});

test('S2: installer refuses a different hook or symlink without changing either', () => {
  const { run, hook, sibling } = gitFixture();
  function refused() {
    assert.deepEqual(run('bun', ['run', 'hooks:install']), {
      code: 1,
      stdout: '',
      stderr: 'Refusing to replace the existing pre-commit hook.\n',
    });
  }
  writeFileSync(hook, 'existing pre-commit\n', { mode: 0o640 });
  refused();
  assert.equal(readFileSync(hook, 'utf8'), 'existing pre-commit\n');
  assert.equal(lstatSync(hook).mode & 0o777, 0o640);
  rmSync(hook);
  symlinkSync(sibling, hook);
  refused();
  assert.equal(readlinkSync(hook), sibling);
  assert.equal(readFileSync(sibling, 'utf8'), 'existing pre-push\n');
});

test('S2: installer does not follow a symlink to a shared hooks directory', () => {
  const { run, hook } = gitFixture();
  const shared = mkdtempSync(join(tmpdir(), 'magenis-shared-hooks-'));
  directories.push(shared);
  const directory = dirname(hook);
  const sharedHooks = join(shared, 'hooks');
  renameSync(directory, sharedHooks);
  symlinkSync(sharedHooks, directory);
  assert.deepEqual(run('bun', ['run', 'hooks:install']), {
    code: 1,
    stdout: '',
    stderr: 'Refusing to install outside the local Git hooks directory.\n',
  });
  assert.equal(readlinkSync(directory), sharedHooks);
  assert.equal(existsSync(join(sharedHooks, 'pre-commit')), false);
  assert.equal(readFileSync(join(sharedHooks, 'pre-push'), 'utf8'), 'existing pre-push\n');
});

test('S2: installer refuses effective core.hooksPath without changing Git config or hooks', () => {
  const { cwd, run, hook, sibling } = gitFixture();
  const custom = join(cwd, 'custom-hooks');
  mkdirSync(custom);
  const customHook = join(custom, 'pre-commit');
  writeFileSync(customHook, 'custom pre-commit\n');
  succeeded(run('git', ['config', '--local', 'core.hooksPath', 'custom-hooks']));
  assert.deepEqual(run('bun', ['run', 'hooks:install']), {
    code: 1,
    stdout: '',
    stderr: 'Refusing to install while core.hooksPath is configured.\n',
  });
  succeeded(run('git', ['config', '--get', 'core.hooksPath']), ['custom-hooks']);
  assert.equal(existsSync(hook), false);
  assert.equal(readFileSync(customHook, 'utf8'), 'custom pre-commit\n');
  assert.equal(readFileSync(sibling, 'utf8'), 'existing pre-push\n');
});
