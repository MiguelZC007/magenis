# SonarQube issue cleanup

Branch: `chore/calidad-local` · Delivery strategy: ask-on-risk · Forecast: <400 authored lines.
Runner: Python deployment tests, Vitest, and real local `pnpm quality:full` with disposable services.

## Specs

- S1: «ok corrige todas las issues» — API and test findings from the confirmed issue inventory below.
- S2: «ok corrige todas las issues» — Web findings from the confirmed issue inventory below.
- S3: «prueba el comando pnpm quality:full para saber si todo funciona correctamente»

## Tasks

- T1 [S1] — parent; done; API and existing test assertions; commit `900eb99`.
- T2 [S2] — bounded writer; done; storefront administration refactors; commit `f013aa2`. Risk: item 3 (shared text helper also used by unchanged lot actions).
- T3 [S1–S3] — parent; done; `pnpm quality:full` exit 0 and authenticated readback found 0 open issues on `f013aa2`; verification only.

## Log

- L1: intentalo otra ves
- L2: ok corrige todas las issues
- L3: Local SonarQube authenticated readback: 15 open issues; `new_violations` and `violations` both 15 against 0. Existing coverage thresholds pass (overall 97.3% against 97.1%) and duplication passes (overall 0.3% against 0.9%). No quality threshold, scanner scope, or CI change is intended. Base: `0367aac`.
- L4: Sonar issue inventory (initial file lines; exact analyzer messages):
  - `tests/deployment.test.py:25,48` (`python:S5778` ×2): Refactor this exception test to have only one invocation possibly throwing an exception.
  - `apps/api/src/modules/inventory/adapters/out/prisma-stock.ts:54`, `apps/api/src/modules/sales/adapters/out/prisma-manual-sales.ts:39` (`typescript:S6582` ×2): Prefer using an optional chain expression instead, as it's more concise and easier to read.
  - `apps/api/src/modules/purchases/domain/profit-calculation.ts:159`, `apps/web/src/features/admin/profit-reports.tsx:60` (`typescript:S3358` ×2): Extract this nested ternary operation into an independent statement.
  - `apps/web/src/features/admin/editor.tsx:90` (`typescript:S3776`): Refactor this function to reduce its Cognitive Complexity from 16 to the 15 allowed.
  - `apps/web/src/features/admin/purchase-dialog.tsx:19` (`typescript:S6551`): 'data.get(key) ?? ''' may use Object's default stringification format ('[object Object]') when stringified.
  - `tests/unit/purchases-ui.test.tsx:247` (`typescript:S5906`): Prefer "expect(screen.getAllByRole('alert')).toHaveLength(2)" over this generic assertion for better reporting; it works on any object with a numeric length property.
  - `apps/web/src/features/admin/cashier-customer.tsx:3,34,50` (`typescript:S1874` ×3): 'FormEvent' is deprecated.
  - `apps/web/src/features/admin/cashier-customer.tsx:55` (`typescript:S6551`): 'form.get('name') ?? ''' may use Object's default stringification format ('[object Object]') when stringified.
  - `apps/web/src/features/admin/cashier-customer.tsx:56` (`typescript:S6551`): 'form.get('password') ?? ''' may use Object's default stringification format ('[object Object]') when stringified.
  - `apps/web/src/features/admin/cashier-customer.tsx:114` (`typescript:S6819`): Use <output> instead of the "status" role to ensure accessibility across all devices.
- L5: T1 used the initial Sonar ERROR as RED; the behavior-preserving syntax changes have no meaningful functional RED. The Python deployment suite and Vitest adapters, profit calculation and purchases UI suites passed; the real quality pre-commit accepted `900eb99`. T2 starts.
- L6: Native status regression was RED (expected `OUTPUT`, received `P`) and GREEN after the web refactor. The three focused suites passed 50/50 in the writer and again in the parent. The real pre-commit built and typechecked all packages including Next-generated types and accepted `f013aa2`. T3 runs live Sonar/Playwright, a stock-lot differential in an isolated copy, and an independent static check of that shared helper.
- L7: The base/candidate lot action differential passed in a sterile copy: opening a new lot with its date and purchase price, and linking/unlinking the selected product. stdout, stderr, exit status and test assertions matched.
- L8: Independent static check found no blocker for S2 on `900eb99..f013aa2`: all shared helper consumers are string-producing form controls, centavo rounding and existing validation/locale behavior are preserved. Both immutable diff commands exited 0. The independent check was static only; live probes are parent-owned.
- L9: Real `pnpm quality:full` ran with disposable PostgreSQL/MinIO and the local SonarQube server; exit 0. Contract 3/3, Vitest 169/169, integration 10/10, Playwright 20/20. Scanner reported `QUALITY GATE STATUS: PASSED` on SCM revision `f013aa245455512ba3f04b4326ca5883e949b4f5`. Authenticated readback confirmed gate OK, both violation metrics 0, 0 open issues, overall coverage 97.3% and duplication 0.3%. CI, scanner and Sonar configuration matched the base. PostgreSQL driver and unspecified Python version warnings were present and did not block the gate.
