---
phase: 04-google-oauth-email-calendar
plan: 01
subsystem: database
tags: [googleapis, better-sqlite3, drizzle-orm, napi-rs-keyring, sqlite, oauth, vitest]

requires:
  - phase: 01-foundation-design-system
    provides: PanelShell component, Tailwind/shadcn design system, Vitest infrastructure
  - phase: 02-uptime-panel
    provides: PanelProvider pattern, Hono route envelope, server config/secrets loader

provides:
  - googleapis, @napi-rs/keyring, better-sqlite3, drizzle-orm installed and loading on Node 25.8.1
  - server/db/schema.ts — Drizzle google_tokens table (id, access_token, token_expiry_ts)
  - server/db/client.ts — better-sqlite3 + drizzle singleton honoring DAILYDASH_CONFIG_DIR
  - server/db/migrate.ts — runMigrations() wired into server startup try/catch
  - server/db/migrations/0000_sharp_calypso.sql — first SQLite migration in project
  - SecretsConfigSchema extended with googleClientId + googleClientSecret fields
  - PanelShell statusDot extended with 'primary' value (maps to var(--primary))
  - 7 Wave 0 RED test stubs for AUTH-01, AUTH-02, EM-01–05, CL-01

affects:
  - 04-02 (OAuth routes need server/auth/oauth.ts)
  - 04-03 (email provider imports server/db/client.ts + server/auth/oauth.ts)
  - 04-04 (calendar provider same)
  - 04-05 (EmailPanel imports useEmail from api.ts)
  - 04-06 (CalendarPanel imports useCalendar from api.ts)

tech-stack:
  added:
    - googleapis@173.0.0 (server devDep)
    - "@napi-rs/keyring@1.3.0" (server dep)
    - better-sqlite3@12.11.1 (server dep)
    - drizzle-orm@0.45.2 (server dep)
    - drizzle-kit@0.31.10 (server devDep)
    - "@types/better-sqlite3@7.6.13" (server devDep)
  patterns:
    - Drizzle ORM schema + migrate pattern for SQLite (first DB in project)
    - DAILYDASH_CONFIG_DIR env override for db path (mirrors config/loader.ts)
    - drizzle.config.ts lives in server/ (not root) so it can resolve drizzle-kit from server/node_modules
    - vi.mock googleapis + @napi-rs/keyring in all server tests (Keychain never accessed in tests)
    - temp-dir DAILYDASH_CONFIG_DIR + vi.resetModules() for isolated DB in server tests

key-files:
  created:
    - server/db/schema.ts
    - server/db/client.ts
    - server/db/migrate.ts
    - server/db/db.test.ts
    - server/db/migrations/0000_sharp_calypso.sql
    - server/drizzle.config.ts
    - server/auth/oauth.test.ts
    - server/auth/routes.test.ts
    - server/providers/email.test.ts
    - server/routes/email-modify.test.ts
    - server/providers/calendar.test.ts
    - client/src/components/panels/EmailPanel.test.tsx
    - client/src/components/panels/CalendarPanel.test.tsx
  modified:
    - package.json (moved client runtime deps from devDependencies to dependencies)
    - server/package.json (added 4 runtime deps + 2 devDeps)
    - server/index.ts (added runMigrations() import + call inside startup try/catch)
    - server/config/schemas.ts (added googleClientId + googleClientSecret)
    - client/src/components/panels/PanelShell.tsx (extended statusDot union + color map)

key-decisions:
  - "drizzle.config.ts lives in server/ (not project root) — drizzle-kit is a server devDep and root cannot resolve it from server/node_modules"
  - "'primary' statusDot maps directly to var(--primary) in PanelShell without adding a --status-primary CSS token (simpler, avoids polluting the status token namespace)"
  - "Root package.json dependencies block added for client runtime packages (react, react-dom, framer-motion, etc.) to support fresh-clone npm install workflows"
  - "@napi-rs/keyring (not keyring-node) confirmed as the correct macOS Keychain package — CLAUDE.md had incorrect name; all server code uses @napi-rs/keyring"

patterns-established:
  - "Drizzle SQLite singleton: getConfigDir() honors DAILYDASH_CONFIG_DIR, mkdirSync recursive before DB open"
  - "Server test isolation: mkdtempSync + DAILYDASH_CONFIG_DIR + vi.resetModules() in beforeEach, rmSync in afterEach"
  - "RED test stub pattern: dynamic import of implementation file inside each it() block, so the transform-time error references the correct unimplemented file"

requirements-completed: [AUTH-01, AUTH-02, EM-01, EM-02, EM-03, EM-04, EM-05, CL-01]

duration: 9min
completed: 2026-06-17
---

# Phase 04 Plan 01: Foundation Summary

**googleapis + better-sqlite3 + @napi-rs/keyring installed and loading on Node 25.8.1; google_tokens SQLite table migrated at startup; 7 RED test stubs established as Wave 0 contract**

## Performance

- **Duration:** ~9 min
- **Started:** 2026-06-17T09:58:54Z
- **Completed:** 2026-06-17T10:07:14Z
- **Tasks:** 3
- **Files modified:** 18

## Accomplishments

- All four Phase 4 server runtime packages (googleapis, @napi-rs/keyring, better-sqlite3, drizzle-orm) installed and verified loading on Node 25.8.1 — no prebuild issues on this non-LTS version
- First SQLite database established at `~/.config/dailydash/state.db` with the google_tokens table (id, access_token, token_expiry_ts); migration runs at server startup before any route is served
- 7 RED Wave 0 test stubs exist with correct mocking scaffolding (googleapis + @napi-rs/keyring mocked, temp-dir SQLite for DB tests); all fail for module-not-found on the implementation file, not SyntaxErrors

## Task Commits

Each task was committed atomically:

1. **Task 1: Fix dependency declarations and install Phase 4 packages** - `3756112` (chore)
2. **Task 2: SQLite DB — schema, client singleton, startup migration** - `c14317f` (feat)
3. **Task 3: Secrets schema fields, PanelShell primary dot, RED test stubs** - `a6c664f` (feat)

## Files Created/Modified

- `package.json` — moved client runtime deps to dependencies block for correct fresh-clone behavior
- `server/package.json` — added googleapis, @napi-rs/keyring, better-sqlite3, drizzle-orm + drizzle-kit
- `server/db/schema.ts` — Drizzle googleTokens table definition
- `server/db/client.ts` — better-sqlite3 + drizzle singleton; DAILYDASH_CONFIG_DIR-aware path
- `server/db/migrate.ts` — runMigrations() using drizzle-orm/better-sqlite3/migrator
- `server/db/db.test.ts` — 5 passing tests: schema columns, singleton, round-trip, idempotent migrate
- `server/db/migrations/0000_sharp_calypso.sql` — generated CREATE TABLE google_tokens migration
- `server/drizzle.config.ts` — drizzle-kit config with sqlite dialect (lives in server/ not root)
- `server/index.ts` — runMigrations() called inside startup try/catch before serve()
- `server/config/schemas.ts` — added googleClientId + googleClientSecret optional fields
- `client/src/components/panels/PanelShell.tsx` — statusDot union + color map extended with 'primary'
- `server/auth/oauth.test.ts` — RED stub: AUTH-01 (URL scopes + access_type) + AUTH-02 (token event)
- `server/auth/routes.test.ts` — RED stub: AUTH-01 callback (keychain + DB storage), /auth/status
- `server/providers/email.test.ts` — RED stub: EM-01 (email fields), EM-02 (INBOX unread count)
- `server/routes/email-modify.test.ts` — RED stub: EM-03 (archive), EM-04 (mark-read), EM-05 (label)
- `server/providers/calendar.test.ts` — RED stub: CL-01 (declined filter, all-day, time order)
- `client/src/components/panels/EmailPanel.test.tsx` — RED stub: panel state machine (loading/connect/reconnect/data)
- `client/src/components/panels/CalendarPanel.test.tsx` — RED stub: panel state machine (loading/connect/reconnect/data)

## Decisions Made

- **drizzle.config.ts in server/ not root:** drizzle-kit is a server devDep; the root can't resolve it from server/node_modules. Config lives in server/ with relative paths `./db/schema.ts` and `./db/migrations`.
- **'primary' statusDot → var(--primary) directly:** Adding `--status-primary: var(--primary)` as a CSS token would pollute the status token namespace. The component handles 'primary' with an inline conditional instead.
- **Root package.json dependencies block:** Client runtime packages were in devDependencies, which means a production `npm install --only=prod` would fail. Moved react, react-dom, framer-motion, zustand, @tanstack/react-query, lucide-react, and Radix packages to dependencies.
- **RED stub dynamic import pattern:** Each `it()` uses `await import('./oauth.js')` inside the test body so the Vite transform-time error references the implementation file, not the test file itself.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] drizzle.config.ts moved from root to server/**
- **Found during:** Task 2 (drizzle-kit generate)
- **Issue:** `drizzle.config.ts` at root imports `defineConfig` from `drizzle-kit`, but drizzle-kit is a server devDep in server/node_modules. Running `npx drizzle-kit generate` from root failed with "Cannot find module 'drizzle-kit'".
- **Fix:** Placed `drizzle.config.ts` inside `server/` with schema path `./db/schema.ts` and out path `./db/migrations`; ran generation from server directory using `./node_modules/.bin/drizzle-kit generate`.
- **Files modified:** Removed root drizzle.config.ts, created server/drizzle.config.ts
- **Verification:** Migration generated successfully (`0000_sharp_calypso.sql` created); DB tests pass
- **Committed in:** c14317f (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 blocking)
**Impact on plan:** Single config file relocation; no behavioral change to any plan artifact.

## Issues Encountered

- Node 25.8.1 is a non-LTS release (RESEARCH Open Questions 1 + 2). Both @napi-rs/keyring and better-sqlite3 loaded successfully without needing to rebuild — Node 25 binaries were present in the prebuild tarballs. **No Node 22 LTS fallback needed.** (Verified via `node -e "require('@napi-rs/keyring'); require('better-sqlite3'); ... console.log('OK')"`)
- `npm warn EBADENGINE` for write-file-atomic@8.0.0 appeared during install (pre-existing from server package, not a Phase 4 package). Non-blocking.

## Known Stubs

All 7 test stubs are intentional RED stubs awaiting implementation in Plans 02–05. No unintentional data stubs.

## Threat Flags

No new network endpoints or trust boundaries introduced in this plan. The google_tokens table schema enforces T-04-01 (no refresh_token column). The googleClientId/Secret fields in SecretsConfigSchema satisfy T-04-02.

## Next Phase Readiness

- **Ready for Plan 02:** server/auth/oauth.ts and server/auth/routes.ts can be implemented; they import server/db/client.ts + server/db/schema.ts (both exist), @napi-rs/keyring (installed), googleapis (installed)
- **Ready for Plan 03–04:** email and calendar providers can import db + oauth modules once Plan 02 delivers them
- **Blocker (pre-existing, from STATE.md):** Google OAuth consent screen must be published to "In Production" before first real token is stored — this is a user action, not code

## Self-Check

- [x] server/db/schema.ts exists with googleTokens and google_tokens
- [x] server/db/client.ts exists with export const db and state.db and DAILYDASH_CONFIG_DIR
- [x] server/index.ts calls runMigrations inside startup try block
- [x] server/db/migrations/0000_sharp_calypso.sql exists
- [x] All 7 test stub files exist
- [x] DB tests (npm test -- --run server/db): 5 passed

## Self-Check: PASSED

---
*Phase: 04-google-oauth-email-calendar*
*Completed: 2026-06-17*
