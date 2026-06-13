---
phase: 01-foundation-design-system
plan: "01"
subsystem: backend-scaffold
tags: [hono, vitest, zod, monorepo, bff, config-loader, atomic-write, provider-contract]
dependency_graph:
  requires: []
  provides:
    - server/config/loader.ts (CONFIG_PATH, loadConfig, loadSecrets)
    - server/config/schemas.ts (AppConfigSchema, SecretsConfigSchema, AppStateSchema)
    - server/routes/load.ts (GET /api/load — atomic lastOpenedAt write)
    - server/routes/status.ts (GET /api/status — health probe)
    - server/app.ts (Hono app, route registration)
    - server/index.ts (serve() entry point with startup validation)
    - server/providers/types.ts (PanelProvider, PanelResponse contracts)
    - vitest.config.ts (root test infra, jsdom + node env split)
  affects: []
tech_stack:
  added:
    - hono@4.12.25
    - "@hono/node-server@2.0.4"
    - zod@4.4.3
    - write-file-atomic@8.0.0
    - vitest@4.1.8
    - concurrently@10.0.3
    - tsx@4.22.4
    - typescript@6.0.3
    - "@testing-library/jest-dom@6.x"
    - "@testing-library/react@16.3.2"
    - jsdom@29.1.1
    - "@vitejs/plugin-react@6.0.2"
    - "@tailwindcss/vite@4.3.1"
  patterns:
    - Hono BFF with CORS + logger middleware
    - Zod v4 schema-validated config/secrets loading with DAILYDASH_CONFIG_DIR test override
    - write-file-atomic for crash-safe state.json persistence
    - vitest environmentMatchGlobs to run server tests in node env (not jsdom)
    - TypeScript 6 tsconfig split (bundler for client, nodenext for server, types:["node"])
key_files:
  created:
    - package.json
    - tsconfig.json
    - .gitignore
    - vitest.config.ts
    - server/package.json
    - server/tsconfig.json
    - server/config/schemas.ts
    - server/config/loader.ts
    - server/config/loader.test.ts
    - server/routes/status.ts
    - server/routes/load.ts
    - server/routes/load.test.ts
    - server/app.ts
    - server/index.ts
    - server/providers/types.ts
    - client/src/test-setup.ts
  modified: []
decisions:
  - "CONFIG_PATH uses lazy getters (not eagerly-evaluated const) so DAILYDASH_CONFIG_DIR env override is honored when tests set it before importing the module"
  - "vitest environmentMatchGlobs used to run server tests in 'node' env and client tests in 'jsdom' env — avoids 14 tests needing env:node comments"
  - "write-file-atomic installed in server/package.json (not root) since it is a runtime dep of the backend only"
  - "loadConfig/loadSecrets use create-with-defaults pattern: if file absent, write defaults then return — avoids startup failure for new installs"
metrics:
  duration_minutes: 5
  completed_date: "2026-06-13"
  tasks_completed: 3
  files_created: 16
---

# Phase 01 Plan 01: Monorepo Scaffold + Hono BFF Backend Summary

**One-liner:** Hono BFF backend with Zod-validated file-based config/secrets, atomic state.json write, PanelProvider contract, and Vitest test infrastructure (14/14 tests green).

## What Was Built

This plan establishes the monorepo root scaffold and the complete backend slice of the walking skeleton:

- **Root scaffold**: `package.json` (monorepo root with `dev`/`build`/`test` scripts using `concurrently` + `tsx`), `tsconfig.json` base, `.gitignore`, `vitest.config.ts` with per-environment routing (server → node, client → jsdom).
- **Server TypeScript config**: `server/tsconfig.json` extending root with `moduleResolution: nodenext`, `types: ["node"]` (required for TS6 — Pitfall 2), explicit `.js` extensions on all local imports.
- **Zod v4 schemas**: `AppConfigSchema`, `SecretsConfigSchema`, `AppStateSchema` with defaults and Zod v4 idioms (no deprecated `z.string().email()`).
- **Config loader**: `server/config/loader.ts` with `loadConfig()`, `loadSecrets()`, `ensureConfigDir()`, and `CONFIG_PATH` (lazy getters so `DAILYDASH_CONFIG_DIR` test override resolves correctly). Path anchored to `homedir()` — never from HTTP input (T-01-05).
- **Hono routes**: `GET /api/status` → `{ok:true}`; `GET /api/load` → reads prior `AppState`, writes `{lastOpenedAt}` atomically via `write-file-atomic`, returns ONLY the prior `lastOpenedAt` (never secrets — T-01-02/FND-03).
- **Hono app**: `server/app.ts` with `logger()` + `cors('/api/*')` + both routes. `server/index.ts` with startup Zod validation in try/catch + `process.exit(1)` on failure (T-01-04).
- **PanelProvider contract**: `server/providers/types.ts` — `PanelProvider<TData>` (id, fetch, getOrFetch, lastFetchedAt) + `PanelResponse<TData>` (data, lastFetchedAt, error) for Phase 2+ panels.
- **Test suite (14 tests, all green)**:
  - `loader.test.ts` — 7 tests: valid config parses with defaults, wrong-typed field throws Zod error, absent file creates defaults, secrets parse clean, empty `{}` secrets parse, absent secrets creates defaults, CONFIG_PATH exports all three paths.
  - `load.test.ts` — 7 tests: null return on first call, state.json created after call, prior value returned on second call, timestamp updated on disk, restart-survival (second call returns value written by first), no secret keys in response body, `/api/status` returns `{ok:true}`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical Functionality] CONFIG_PATH implemented as lazy getters instead of eagerly-evaluated object**
- **Found during:** Task 2 implementation
- **Issue:** The plan example showed `CONFIG_PATH` as an eagerly-evaluated `const` object (`{ config: join(CONFIG_DIR, 'config.json'), ... }`). With `DAILYDASH_CONFIG_DIR` read at module load time, tests that set the env AFTER importing the module would get the wrong paths, breaking the test isolation guarantee.
- **Fix:** Implemented `CONFIG_PATH` with ES getters (`get config() { return join(getConfigDir(), 'config.json') }`) so the env variable is resolved fresh on each access. This makes the test override work correctly without `vi.mock()`.
- **Files modified:** `server/config/loader.ts`

**2. [Rule 2 - Missing Critical Functionality] vitest environmentMatchGlobs added for server test isolation**
- **Found during:** Task 1 scaffold
- **Issue:** The plan specified `environment: 'jsdom'` as the global environment. Without an override, server tests would run in jsdom (a DOM environment), which adds unnecessary overhead and could mask Node.js-specific behavior.
- **Fix:** Added `environmentMatchGlobs` to `vitest.config.ts` to route `server/**/*.test.ts` to `node` env and `client/src/**/*.test.{ts,tsx}` to `jsdom`. Server tests run in the correct environment without per-file `@vitest-environment node` comments.
- **Files modified:** `vitest.config.ts`

## Threat Surface Scan

No new threat surface beyond the plan's documented STRIDE register. The `/api/load` response leakage guard (T-01-02) is enforced by test assertion in `load.test.ts` and by the route returning only `{ lastOpenedAt }`. The config dir is anchored to `homedir()` (T-01-05). Secrets file is outside the repo tree by construction (T-01-01).

## Known Stubs

None — this plan creates backend infrastructure (no data stubs or placeholder values that flow to UI rendering).

## Self-Check: PASSED

- `server/config/loader.ts` — FOUND
- `server/routes/load.ts` — FOUND
- `server/providers/types.ts` — FOUND
- `vitest.config.ts` — FOUND
- `.gitignore` — FOUND
- Commit 176f851 (RED scaffold) — FOUND
- Commit 92a7190 (GREEN loader) — FOUND
- Commit 3e08a7a (GREEN Hono app) — FOUND
- 14/14 server tests passing — VERIFIED
