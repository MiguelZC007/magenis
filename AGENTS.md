# Repository Guidelines

## E2E: describe the flow in Spanish

- When adding or editing a scenario in `tests/e2e/*.spec.ts`, title `test()` in Spanish with the actor and expected outcome, e.g. `Cliente comprador: envía una cotización y ve su aprobación en Mis pedidos`.
- Wrap each meaningful action and its assertions in `await test.step('…', async () => { … })` so the Spanish descriptions appear in the Playwright report. Group fields for one action; start a new step whenever the actor or goal changes.
- Example steps: `El cliente agrega un abrigo al carrito` → `El cliente envía la cotización y la ve pendiente` → `El vendedor aprueba la cotización` → `El cliente comprueba que figura como aprobada en Mis pedidos`.
- Import `test` and `expect` from `./fixtures`. Use `adminPage` and `actors.customer(...)` for separate sessions. For cleanup, use `data` factories, prefix manually created product and customer names with `data.key`, and call `data.trackUploads(page)` before uploads.

## Workspace and contracts

- Bun 1.4.5 (`.bun-version`), Node.js 26.13.1 for Vitest/V8 and Playwright, `bun ci`. Copy each `.env.example` to its ignored `.env`: root for API/Prisma, `apps/web/` for web. Report vulnerabilities via `SECURITY.md`.
- `bun run dev` runs `bun run prepare:workspace` once (build shared contract, generate Prisma client) before starting both apps. After contract or schema edits, rerun preparation. Apps consume `packages/api-contract/dist`; Vitest aliases the source.
- Edit `apps/api/prisma/schema.prisma`, not `apps/api/src/generated`. Apply migrations with `bun run --cwd apps/api db:deploy` against the intended `DATABASE_URL`.
- Define routes in `packages/api-contract/src/endpoints.ts` (`API_ENDPOINTS`) without `/api`; use the descriptor in controller and client. API money is in centavos. Product rules: `docs/SRS.md`.
- Before editing Next.js, follow `apps/web/AGENTS.md` and read the relevant installed guide under `apps/web/node_modules/next/dist/docs/`. Keep `apps/web/messages/{es,en}.json` keys aligned.

## Verification

- Run `bun run build` before contract, integration or E2E tests: they use compiled artifacts. `bun check` checks all four projects including tests; `bun check -p apps/web` checks only the web app. `bun run typecheck` also generates route types before checking.
- `bun test` runs contract, cache and local hook checks. `bun run test:contract`, `bun run test:unit` and `bun run test:integration` cache successful runs; append `--force` to rerun. For one unit file use `bun run vitest run tests/unit/cashier-ui.test.tsx`.
- Integration requires MinIO and a separate PostgreSQL database. With `TEST_DATABASE_URL` exported, run `DATABASE_URL="$TEST_DATABASE_URL" bun run --cwd apps/api db:deploy` first.
- `bun run test:coverage` merges unit and integration coverage into `coverage/combined/lcov.info` for SonarQube and enforces ≥95% each for branches, functions, statements and lines.
- Local E2E restores `.e2e-seed/` into temporary Docker services when present (see README). This is a private, frozen snapshot: never commit it or regenerate it unless explicitly requested. Without it or in CI, E2E uses `TEST_DATABASE_URL`, MinIO and the sample seed.
- Playwright migrates and seeds the test database itself, then starts web/API on 3411/4311. Set `TEST_ADMIN_PASSWORD` or `SEED_ADMIN_PASSWORD`. Install Chromium with `bun run playwright install chromium`.
- E2E runs locally: `bun run test:e2e` or `bun run test:e2e:ui`. Select one scenario by file and line: `bun run test:e2e tests/e2e/inventory.spec.ts:8`. Omit `:8` for the whole file.
- `bun run biome:check` runs Biome on JS/TS/JSON; `bun run biome check --write <paths>` also organizes imports. Use `bun fmt <paths>` for Markdown, YAML and CSS.
- `bun run hooks:install` enables `bun run quality` on the entire working tree at commit time (lint → build → typecheck → Knip → format check). `bun run quality:sonar` adds contract, unit, integration and SonarQube (≥97.1% coverage, zero issues, ≤0.9% duplication); `bun run quality:full` adds E2E.

## Branches and deployment

- **Pushes to `develop` deploy to production after CI passes** (`docs/DEPLOYMENT.md`). Branch from updated `develop` (`git pull --ff-only`). PRs: task → `develop`, only `develop` → `main`. `MiguelZC007` gives final approval and merges. Preserve both branches; fast-forward pushes only.
- Use imperative Spanish commit subjects (`feat:`, `fix:`, `docs:`). Include verification, linked issues and screenshots for UI changes in PRs. Use `bash -ic 'gh-personal pr list --repo github.com/MiguelZC007/magenis'` from non-interactive shells.
- After merge, remove the remote task branch, update local `develop`, then `git branch -d <task-branch>`.
