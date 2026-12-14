import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

function install() {
  const config = spawnSync('git', ['config', '--get', 'core.hooksPath'], { stdio: 'ignore' });
  if (config.status === 0)
    throw new Error('Refusing to install while core.hooksPath is configured.');
  if (config.status !== 1)
    throw config.error ?? new Error('Could not check Git hook configuration.');

  // Preserve symlinks in Git's path so the directory check below can reject them.
  const hook = resolve(
    execFileSync('git', ['rev-parse', '--git-path', 'hooks/pre-commit'], {
      encoding: 'utf8',
    }).trimEnd(),
  );
  const directory = dirname(hook);
  const hooksDirectory = lstatSync(directory, { throwIfNoEntry: false });
  if (hooksDirectory && !hooksDirectory.isDirectory()) {
    throw new Error('Refusing to install outside the local Git hooks directory.');
  }

  const source = readFileSync(new URL('../.githooks/pre-commit', import.meta.url));
  const existing = lstatSync(hook, { throwIfNoEntry: false });
  const previous = existing?.isFile() ? readFileSync(hook) : undefined;
  const upgrade = previous?.toString() === '#!/bin/sh\nexec pnpm quality\n';
  if (existing && !upgrade && !previous?.equals(source)) {
    throw new Error('Refusing to replace the existing pre-commit hook.');
  }
  if (!existing) {
    mkdirSync(directory, { recursive: true });
    writeFileSync(hook, source, { flag: 'wx', mode: 0o755 });
  }
  if (upgrade) writeFileSync(hook, source);
  chmodSync(hook, 0o755);
  console.log(
    existing && !upgrade ? 'Pre-commit hook is already installed.' : 'Installed pre-commit hook.',
  );
}

try {
  install();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
