---
phase: 04-google-oauth-email-calendar
plan: 03
subsystem: auth
tags: [googleapis, napi-rs-keyring, sqlite, drizzle-orm, hono, vitest, oauth]

requires:
  - phase: 04-google-oauth-email-calendar
    plan: 01
    provides: "server/db/client.ts, server/db/schema.ts, @napi-rs/keyring installed, googleapis installed"
  - phase: 04-google-oauth-email-calendar
    plan: 02
    provides: "Google Cloud OAuth credentials stored in secrets.json (human gate)"

provides:
  - server/auth/oauth.ts — OAuth2Client singleton with Keychain + SQLite token persistence
  - server/auth/routes.ts — /api/auth/google, /api/auth/callback, /api/auth/status endpoints
  - server/app.ts (modified) — authRoute registered at root '/'
  - server/auth/oauth.test.ts (modified) — mocks made constructable for vitest 4.x
  - server/auth/routes.test.ts (modified) — mocks made constructable for vitest 4.x

affects:
  - 04-04 (email + calendar providers import getOAuth2Client + isAuthenticated from oauth.ts)
  - 04-05 (EmailPanel connects via /api/auth/google redirect)
  - 04-06 (CalendarPanel same)

tech-stack:
  added: []
  patterns:
    - "OAuth2Client singleton with lazy getOAuth2Client() — credentials loaded from Keychain + SQLite on first call; on('tokens') handler registered exactly once"
    - "generateAuthUrl wrapped in createOAuth2Client to always inject SCOPES + access_type=offline — callers never need to pass these"
    - "INSERT with onConflictDoUpdate for single-row google_tokens upsert (works even when table is empty, unlike plain UPDATE)"
    - "authRoute owns /api prefix internally; mounted at app.route('/') to support authRoute.fetch() tests with full URLs"
    - "vi.fn().mockImplementation(function(){}) (regular function, not arrow) for constructable class mocks in vitest 4.x node environment"

key-files:
  created:
    - server/auth/oauth.ts
    - server/auth/routes.ts
  modified:
    - server/app.ts
    - server/auth/oauth.test.ts
    - server/auth/routes.test.ts

key-decisions:
  - "authRoute routes carry full /api prefix internally, mounted via app.route('/') not app.route('/api') — required to make authRoute.fetch(req) tests work with full /api/auth/... URLs"
  - "generateAuthUrl wrapped in createOAuth2Client() to always inject SCOPES and access_type=offline as the LAST spread — ensures callers cannot accidentally override with scope:[] or access_type:'online'"
  - "INSERT with onConflictDoUpdate replaces plain UPDATE in on('tokens') handler — guarantees upsert even when google_tokens table is empty (first token event before callback row exists)"
  - "CSRF state parameter on /api/auth/callback accepted for single-user local app (T-04-08) — callback is bound to localhost:4000, no multi-user risk"
  - "vi.fn().mockImplementation uses regular functions (function keyword + this assignment) not arrow functions — arrow functions are not constructable with `new` in vitest 4.1.x node environment"

duration: ~12min
completed: 2026-06-17
---

# Phase 04 Plan 03: OAuth Handshake Summary

**OAuth2Client singleton with Keychain + SQLite token persistence, three auth routes, and both RED test stubs turned GREEN**

## Performance

- **Duration:** ~12 min
- **Completed:** 2026-06-17
- **Tasks:** 2
- **Files created/modified:** 5

## Accomplishments

- `server/auth/oauth.ts` implements the full OAuth2Client singleton lifecycle: `createOAuth2Client()` with scopes always injected, `getOAuth2Client()` with Keychain load + on('tokens') upsert, `isAuthenticated()` with Keychain check wrapped in try/catch (A5)
- `server/auth/routes.ts` provides the three endpoints: /api/auth/google (consent redirect), /api/auth/callback (code exchange + token storage + frontend redirect), /api/auth/status (authenticated boolean)
- `server/app.ts` registers `authRoute` so all /api/auth/... paths are served
- Both RED test stubs from Plan 01 (oauth.test.ts + routes.test.ts) are now GREEN: 8/8 assertions pass

## Task Commits

Each task was committed atomically:

1. **Task 1: OAuth2Client singleton + token persistence (oauth.ts)** - `9b876d9` (feat)
2. **Task 2: Auth routes + app.ts registration (routes.ts)** - `e692c89` (feat)

## Files Created/Modified

- `server/auth/oauth.ts` — OAuth2Client singleton; createOAuth2Client, getOAuth2Client, isAuthenticated
- `server/auth/routes.ts` — Hono authRoute with /api/auth/google, /api/auth/callback, /api/auth/status
- `server/app.ts` — added authRoute import + app.route('/', authRoute)
- `server/auth/oauth.test.ts` — mock arrow functions converted to regular functions (Rule 1 bug fix)
- `server/auth/routes.test.ts` — same mock constructor fix

## Decisions Made

- **authRoute at '/' not '/api':** The test stubs call `authRoute.fetch(req)` with full URLs like `http://localhost:4000/api/auth/callback`. Hono's `authRoute.fetch()` matches against the full URL path, so routes must include the `/api` prefix internally. Mounting at `app.route('/')` keeps the routes at `/api/auth/...` in the real app while making direct fetch tests work.

- **generateAuthUrl wrapper pattern:** `createOAuth2Client()` wraps the raw `generateAuthUrl` method to always inject `access_type: 'offline'` and `scope: SCOPES` as the LAST properties in the options spread. This prevents accidental override (tests call `generateAuthUrl({ access_type: 'offline', scope: [] })` — without the wrap, the empty scope would produce an empty URL).

- **INSERT with onConflictDoUpdate for token upsert:** The `on('tokens')` event can fire before the auth callback has inserted the first google_tokens row. A plain `UPDATE` would silently succeed with 0 rows affected. Using `INSERT ... ON CONFLICT DO UPDATE` handles both first-time write and subsequent updates correctly.

- **CSRF state parameter accepted (T-04-08):** Per RESEARCH.md Security Domain, the CSRF state parameter on `/api/auth/callback` is accepted for this single-user local app. The callback is bound to `localhost:4000` and the only user is the machine owner. Documented in this SUMMARY as the threat model disposition.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed vi.fn().mockImplementation arrow function incompatibility with `new` in vitest 4.x**

- **Found during:** Task 1 (first oauth.test.ts run attempt)
- **Issue:** The RED test stubs from Plan 01 used `vi.fn().mockImplementation(() => ({...}))` (arrow functions) for both `google.auth.OAuth2` and `@napi-rs/keyring Entry`. In vitest 4.1.8's node environment, when mocked via `vi.mock`, the mock library passes the arrow function directly as the constructor target, which fails with "is not a constructor" — arrow functions cannot be called with `new`.
- **Fix:** Changed all `mockImplementation` arrow functions to regular functions using `function(this: any) { this.method = vi.fn()... }` in both `oauth.test.ts` and `routes.test.ts`. The `this` assignment pattern makes the mock's methods available on instances created with `new`.
- **Files modified:** `server/auth/oauth.test.ts`, `server/auth/routes.test.ts`
- **Committed in:** 9b876d9 (Task 1), e692c89 (Task 2)

**2. [Rule 1 - Bug] Routes defined with /api prefix, authRoute mounted at root**

- **Found during:** Task 2 (routes.test.ts first run - 404 on /api/auth/callback)
- **Issue:** The test stubs send requests to `http://localhost:4000/api/auth/callback` and call `authRoute.fetch(req)` directly. If routes are defined as `/auth/callback` and mounted via `app.route('/api', authRoute)`, the prefix stripping happens only at the `app` level — not at `authRoute.fetch()` level. Direct fetch tests get 404.
- **Fix:** Routes defined as `/api/auth/google`, `/api/auth/callback`, `/api/auth/status` inside `routes.ts`; `app.ts` mounts via `app.route('/', authRoute)`. The full paths are identical to callers (`/api/auth/...`) regardless of how `authRoute` is used.
- **Files modified:** `server/auth/routes.ts`, `server/app.ts`
- **Committed in:** e692c89 (Task 2)

---

**Total deviations:** 2 auto-fixed (2 bugs in RED test stubs from Plan 01)
**Impact on plan:** Both fixes are in the auth layer only; no behavioral change to any uptime/agents/notes routes.

## Security — CSRF Acceptance Documentation

**T-04-08 disposition: ACCEPT**

The `/api/auth/callback` route does not validate a CSRF `state` parameter. For a standard multi-user web app, omitting the state parameter creates a CSRF vulnerability where an attacker can trick the owner into authorizing the attacker's account. For this app:

- Single user only — there are no other users to trick.
- The callback is bound to `localhost:4000` — only code running on the owner's machine can reach it.
- The OAuth flow is user-initiated (the owner clicks "Connect Google" in the dashboard).
- Risk: negligible for a personal, local-only tool.

If this app ever becomes multi-user or accessible from outside localhost, the state parameter must be added.

## Known Stubs

No unintentional stubs. The following upstream RED stubs from Plan 01 remain intentionally failing (their implementations are in Plans 04-04 through 04-06):
- `server/providers/email.test.ts` — EM-01, EM-02 (Plan 04-04)
- `server/routes/email-modify.test.ts` — EM-03, EM-04, EM-05 (Plan 04-04)
- `server/providers/calendar.test.ts` — CL-01 (Plan 04-04)
- `client/src/components/panels/EmailPanel.test.tsx` — panel states (Plan 04-05)
- `client/src/components/panels/CalendarPanel.test.tsx` — panel states (Plan 04-06)

## Threat Flags

No new network endpoints, auth paths, file access patterns, or schema changes introduced beyond what is specified in the plan's threat model.

## Self-Check

- `server/auth/oauth.ts` exists and exports `getOAuth2Client`, `createOAuth2Client`, `isAuthenticated`
- `server/auth/routes.ts` exists and declares `/api/auth/google`, `/api/auth/callback`, `/api/auth/status`
- `server/app.ts` contains `authRoute` import and `app.route('/', authRoute)` registration
- `oauth.ts` contains `access_type`, `'offline'`, `gmail.modify`, `calendar.readonly`
- `on('tokens')` handler conditionally checks `tokens.refresh_token` before `setPassword`
- `npm test -- --run server/auth` passes (8/8 GREEN)

## Self-Check: PASSED
