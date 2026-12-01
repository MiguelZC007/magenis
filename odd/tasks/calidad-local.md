# Local quality checks

Branch: `chore/calidad-local` · Delivery strategy: ask-on-risk · Forecast: <400 authored lines.
Runner: Node test runner and pnpm with isolated local fixtures as applicable.

## Specs

- S1: «quisiera agregar knip»
- S2: «y en local durante el precommit se ejecute lint compilacion y tipos y knip y biome. todos estos comandos se podrian ejecutar manualmente con el comando pnpm quality entiendes?»
- S3: «y ademas agregar pnpm quality:sonar, que ejecute todo y ademas sonarqube»
- S4: «y tambien pnpm quality:full, que ejecute todo incluso sonar y e2e en local no en el CI»

## Tasks

- T1 [S1–S4] — bounded writer; implementation and local checks passed in `de22b3b` and `382a9a6`; independent runtime verification blocked by preparer. Risk: item 5 (development dependency and local Git tooling).
- T2 [S3–S4] — parent live verification; blocked: SonarQube analysis token must be configured locally; no source commit.

## Log

- L1: quisiera agregar knip, y en local durante el precommit se ejecute lint compilacion y tipos y knip y biome. todos estos comandos se podrian ejecutar manualmente con el comando pnpm quality entiendes? y ademas agregar pnpm quality:sonar, que ejecute todo y ademas sonarqube, y tambien agregar pnpm quality:full, que ejecute todo incluso sonar y e2e en local no en el CI
- L2: `quality` is the common gate. Keep Sonar's existing contract/coverage inputs under `quality:sonar`, and add browser tests only under `quality:full`. Git hook installation must stay local and preserve existing hook configuration. Keep CI unchanged. Validate command composition in an isolated fixture; live Sonar/browser runs depend on local services.
- L3: The original isolated pnpm fixture timed out because pnpm 12 installs before running scripts by default when a dependency tree is missing. Disabled that behavior only in the fixture. RED reproduced missing commands and the old `quality` chain; `PNPM_CONFIG_REPORTER=silent` removed unrelated package-manager output while preserving the public probes. Git itself forwards pre-commit output to stderr; the focused Git probe passed.
- L4: `node --test tests/local-quality.test.mjs` — GREEN, 8 passed. The real Git hook and pnpm script composition ran in temporary repositories, with build, scanner and browser leaves replaced by fixtures. Existing `check` behavior and fail-fast behavior were observed.
- L5: `pnpm test` passed (3/3); CI workflow had no diff. The first Knip run found 10 items. Four were runtime/config resolution cases, handled with scoped exceptions. Removed unused direct `pg` declarations (the Prisma adapter still brings them) and four unused export declarations, preserving internal callers. `pnpm install --frozen-lockfile` and `pnpm knip` both exited 0.
- L6: With disposable PostgreSQL and MinIO, `pnpm test:coverage` passed 169 unit and 10 integration tests, and `pnpm test:e2e` passed 20 browser tests. The scanner's invocation, coverage prerequisites and placement were verified with a fixture, not by publishing a real SonarQube analysis.
- L7: The first sterile `pnpm quality` reached Knip and exited 2 because the Playwright plugin tried to evaluate its database-dependent configuration. Replaced that plugin's entry discovery with explicit static entry globbing for the config and E2E specs; the real Playwright command and coverage remain unchanged.
- L8: A fresh copy without credentials passed `pnpm install --frozen-lockfile && pnpm quality && pnpm test`. Activated the hook in this clone using `pnpm hooks:install`. Git ran the real base quality chain and accepted commit `de22b3b7ea44ee6bc3d165e6b65c988221dcf902`.
- L9: prueba el comando pnpm quality:full para saber si todo funciona correctamente
- L10: Rebuilt commit passed 169 unit, 10 integration and 20 E2E tests with disposable services. The independent verifier ran zero probes: after correcting the empty-scratch precondition, its provider rejected the index. Its static preservation finding was reproduced in a separate temporary fixture by the parent: the installer returned 0 and created a hook through a symlinked `.git/hooks` directory.
- L11: The requested real `pnpm quality:full` exited 1: `Set SONAR_TOKEN in .env for the monorepo-magenis project.` Base quality, 3 contracts, 169 unit and 10 integration tests passed. Sonar stopped before upload and the chain did not reach E2E; the separate E2E run passed 20/20.
- L12: The persistent symlink regression failed RED, including after a parent-directory guard, because Git's `--path-format=absolute` had already canonicalized the symlink. Resolving Git's raw path lexically and checking the directory with `lstatSync` preserved the symlink for refusal. The focused test passed. The complete fixture suite passed 9/9, and the real pre-commit accepted follow-up `382a9a64e2b1b681644b8faf24bc260bdf56c17d`. CI workflow still has no diff.
