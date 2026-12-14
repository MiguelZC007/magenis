import { rm } from 'node:fs/promises';
import { createCoverageMap } from 'istanbul-lib-coverage';
import { createContext } from 'istanbul-lib-report';
import { create } from 'istanbul-reports';
import { apiSource, instrumenter } from './api-coverage.mjs';

const suite = process.argv[2] ?? 'combined';
if (!['unit', 'integration', 'combined'].includes(suite))
  throw new Error(`Suite inválida: ${suite}`);
const dir = `coverage/${suite}`;
const coverageMap = createCoverageMap({});

async function addReport(name) {
  const report = await Bun.file(`coverage/${name}/coverage-final.json`).json();
  if (!Object.keys(report).length) throw new Error(`Informe vacío: ${name}`);
  coverageMap.merge(report);
}

if (suite === 'combined') {
  await addReport('unit');
  await addReport('integration');
} else {
  for await (const path of new Bun.Glob(`${dir}/raw/*.json`).scan('.')) {
    coverageMap.merge(await Bun.file(path).json());
  }
  if (!coverageMap.files().some((path) => apiSource.test(path))) {
    throw new Error(`No se registró cobertura de la API: ${suite}`);
  }
  if (suite === 'unit') {
    // Include untouched API files with zero hits, just like Vitest does for the web and contract.
    const covered = new Set(coverageMap.files());
    for await (const path of new Bun.Glob('apps/api/src/**/*.ts').scan({ absolute: true })) {
      if (!apiSource.test(path) || path.endsWith('.d.ts') || covered.has(path)) continue;
      instrumenter.instrumentSync(await Bun.file(path).text(), path);
      coverageMap.addFileCoverage(instrumenter.lastFileCoverage());
    }
    await addReport('unit');
  }
  await rm(`${dir}/raw`, { recursive: true });
}

const context = createContext({ dir, coverageMap });
for (const type of ['lcovonly', 'json', 'text-summary']) create(type).execute(context);
if (suite === 'combined') {
  const summary = coverageMap.getCoverageSummary();
  for (const metric of ['branches', 'functions', 'statements', 'lines']) {
    if (!(summary[metric].pct >= 95)) {
      console.error(`${metric}: se requiere al menos 95 % de cobertura.`);
      process.exitCode = 1;
    }
  }
}
