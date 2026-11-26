import { mkdir, access } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
if (!process.env.SONAR_TOKEN)
  throw new Error('Set SONAR_TOKEN in .env for the monorepo-magenis project.');
for (const report of ['coverage/unit/lcov.info', 'coverage/integration/lcov.info'])
  await access(report);
const cache = join(homedir(), '.cache', 'magenis-sonar');
await mkdir(cache, { recursive: true });
const uid = process.getuid();
const gid = process.getgid();
const child = spawn(
  'docker',
  [
    'run',
    '--rm',
    '--network',
    'host',
    '--user',
    uid + ':' + gid,
    '-e',
    'SONAR_TOKEN',
    '-e',
    'SONAR_HOST_URL',
    '-e',
    'SONAR_USER_HOME=/tmp/sonar-home',
    '-v',
    cache + ':/tmp/sonar-home',
    '-v',
    process.cwd() + ':/usr/src',
    '-w',
    '/usr/src',
    'sonarsource/sonar-scanner-cli:latest',
    '-Dsonar.qualitygate.wait=true',
  ],
  {
    stdio: 'inherit',
    env: { ...process.env, SONAR_HOST_URL: process.env.SONAR_HOST_URL ?? 'http://127.0.0.1:9004' },
  },
);
child.on('error', (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.on('exit', (code, signal) => {
  process.exitCode = signal ? 1 : code;
});
