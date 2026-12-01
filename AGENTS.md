# Repository Guidelines

## Project Structure & Module Organization

- `apps/web/src/app/[locale]` contains the Next.js storefront and admin routes. UI features live in `apps/web/src/features`, translations in `apps/web/messages`, and static assets in `apps/web/public`.
- `apps/api/src/modules` contains NestJS business modules, application ports, and Prisma and S3 adapters. The database schema and migrations live in `apps/api/prisma`.
- `packages/api-contract` defines shared endpoints and transport types. `packages/tsconfig` holds shared compiler settings. See `docs/SRS.md` for product rules and `docs/DEPLOYMENT.md` for production setup.

## Build, Test, and Development Commands

Use Node.js 26.13.1 and pnpm 12.23.0. Copy the root and web `.env.example` files to their corresponding `.env` files and configure local PostgreSQL and MinIO.

- `pnpm install --frozen-lockfile` installs the pinned dependencies.
- `pnpm --filter @magenis/api db:deploy` applies migrations to the configured database.
- `pnpm dev` prepares the workspace and starts both applications.
- `pnpm build` builds the contract, API, and web app. `pnpm typecheck` checks the workspace and tests.
- `pnpm test` checks the shared routes, translation keys, and test cache.

## Coding Style & Naming Conventions

Use strict TypeScript, two-space indentation, kebab-case filenames, and PascalCase for components and classes. Biome checks JavaScript, TypeScript, and JSON with single quotes in code, trailing commas where allowed, and a 100-column print width. Run `pnpm check` and apply safe fixes and import sorting with `pnpm exec biome check --write <paths>`. Use Prettier for Markdown, YAML, and CSS.

Read `apps/web/AGENTS.md` before editing Next.js code. Keep Spanish and English message keys aligned. Register new routes in `API_ENDPOINTS` and use centavos for API money values.

## Testing Guidelines

- `pnpm test:unit` runs Vitest files named `*.test.ts` or `*.test.tsx` under `tests/unit`.
- `pnpm test:integration` runs Node tests named `*.integration.mjs` under `tests`. Apply migrations to the separate `TEST_DATABASE_URL` database first.
- Run Playwright manually with `pnpm test:e2e` or `pnpm test:e2e:ui`. Build first and install Chromium with `pnpm exec playwright install chromium`. Browser specs live under `tests/e2e`.
- `pnpm hooks:install` enables the local pre-commit, which runs `pnpm quality` (Biome lint, build, type checking, Knip, and Biome format checking).
- `pnpm quality:sonar` adds contract, unit and integration checks, plus SonarQube. The thresholds are at least 97.1% coverage, zero issues, and at most 0.9% duplication.
- `pnpm quality:full` adds Playwright E2E to `pnpm quality:sonar`. The quality commands are local; CI keeps its existing checks.

## Commit & Pull Request Guidelines

Start from updated `develop` (`git pull --ff-only`). Commit on a task branch and open a PR to `develop`. Open PRs to `main` only from `develop`. `MiguelZC007` gives final approval and merges PRs into either branch. Preserve both branches and use fast-forward pushes.

After a task PR merges, remove the task branch from GitHub. Update local `develop`, then delete the local branch with `git branch -d <task-branch>`.

Use `gh-personal` for `MiguelZC007/magenis`. From a non-interactive shell, run commands like `bash -ic 'gh-personal pr list --repo github.com/MiguelZC007/magenis'`.

Use imperative Spanish commit subjects (`feat:`, `fix:`, `docs:`). PRs should summarize changes, report verification, link issues, and include screenshots for visible UI changes. Store credentials in ignored `.env` files and follow `SECURITY.md` for vulnerability reports.
