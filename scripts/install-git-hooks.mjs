import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

function install() {
  const config = spawnSync('git', ['config', '--get', 'core.hooksPath'], { stdio: 'ignore' });
  if (config.status === 0)
    throw new Error('Refusing to install while core.hooksPath is configured.');
  if (config.status !== 1)
    throw config.error ?? new Error('Could not check Git hook configuration.');

  const hook = execFileSync(
    'git',
    ['rev-parse', '--path-format=absolute', '--git-path', 'hooks/pre-commit'],
    {
      encoding: 'utf8',
    },
  ).trimEnd();
  const source = readFileSync(new URL('../.githooks/pre-commit', import.meta.url));
  const existing = lstatSync(hook, { throwIfNoEntry: false });
  if (existing && (!existing.isFile() || !readFileSync(hook).equals(source))) {
    throw new Error('Refusing to replace the existing pre-commit hook.');
  }
  if (!existing) {
    mkdirSync(dirname(hook), { recursive: true });
    writeFileSync(hook, source, { flag: 'wx', mode: 0o755 });
  }
  chmodSync(hook, 0o755);
  console.log(existing ? 'Pre-commit hook is already installed.' : 'Installed pre-commit hook.');
}

try {
  install();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
