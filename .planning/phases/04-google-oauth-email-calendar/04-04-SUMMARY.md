---
phase: 04-google-oauth-email-calendar
plan: 04
subsystem: email
tags: [googleapis, gmail, hono, vitest, zod, oauth, provider, routes]

requires:
  - phase: 04-google-oauth-email-calendar
    plan: 03
    provides: "server/auth/oauth.ts getOAuth2Client() + isAuthenticated() singleton"
  - phase: 04-google-oauth-email-calendar
    plan: 01
    provides: "server/providers/email.test.ts + server/routes/email-modify.test.ts RED stubs, PanelProvider<TData> interface"

provides:
  - server/providers/email.ts — EmailProvider (PanelProvider<EmailData>) + EmailMessage/EmailData types + emailProvider singleton
  - server/routes/email.ts — GET /api/email → PanelResponse<EmailData>
  - server/routes/email-modify.ts — POST /api/email/modify (archive | mark-read | apply-label)
  - server/routes/labels.ts — GET /api/labels → { labels: Label[] }
  - server/app.ts (modified) — emailRoute, emailModifyRoute, labelsRoute registered

affects:
  - 04-05 (EmailPanel consumes GET /api/email and POST /api/email/modify)
  - 04-06 (CalendarPanel — not affected by email slice)

tech-stack:
  added: []
  patterns:
    - "EmailProvider.fetch() short-circuits to authenticated:false when !isAuthenticated() — no Gmail API call (D-01)"
    - "labels.get(INBOX).messagesUnread for true unread count — independent of 25-row display cap (EM-02, D-08)"
    - "Promise.all of 25 messages.get(format METADATA, metadataHeaders From/Subject/Date) — avoids full message bodies"
    - "AUTH_ERROR classification: invalid_grant / 'Token has been expired' / status 401 → 'AUTH_ERROR' (Pattern 7, Pitfall 10)"
    - "emailModifyRoute uses full /api prefix internally, mounted at app.route('/') — same pattern as authRoute for direct route.fetch() test compatibility"
    - "DB client mocked in unit tests so oauth.ts db.select() doesn't hit unmigrated temp SQLite"
    - "Zod validation on POST /api/email/modify body — unknown actions and missing labelId rejected (T-04-12)"

key-files:
  created:
    - server/providers/email.ts
    - server/routes/email.ts
    - server/routes/email-modify.ts
    - server/routes/labels.ts
  modified:
    - server/app.ts
    - server/providers/email.test.ts
    - server/routes/email-modify.test.ts

key-decisions:
  - "emailModifyRoute uses /api prefix internally, mounted at root '/' — same pattern as authRoute (Plan 03 deviation 2) so direct route.fetch() tests with full /api/email/modify URLs work correctly"
  - "DB client mocked in both email.test.ts and email-modify.test.ts — oauth.ts calls db.select().from(googleTokens) when loading cached access tokens, which requires the google_tokens table; temp test directories don't have a migrated DB, so the mock is required for unit tests"
  - "Arrow function → regular function for OAuth2 and Entry mocks — vitest 4.x node environment cannot call arrow functions with `new`; same root cause as Plan 03 deviation 1"
  - "AUTH_ERROR classification throws from fetch() — route catches and sets response.error so the panel receives the string 'AUTH_ERROR' and can render Reconnect state distinct from generic errors"

duration: ~5min
completed: 2026-06-17
---

# Phase 04 Plan 04: Email Backend Slice Summary

**EmailProvider + 4 email endpoints with mocked-test GREEN — turning EM-01 through EM-05 RED stubs to GREEN**

## Performance

- **Duration:** ~5 min
- **Completed:** 2026-06-17
- **Tasks:** 2
- **Files created/modified:** 7

## Accomplishments

- `server/providers/email.ts`: EmailProvider implements PanelProvider<EmailData>; short-circuits to `authenticated:false` when not authenticated; fetches true unread count via `labels.get(INBOX).messagesUnread` independent of the 25-row cap; fetches 25 messages via `Promise.all` of METADATA-format gets; classifies AUTH_ERROR per Pattern 7; `emailProvider` singleton exported
- `server/routes/email.ts`: GET /api/email returns `PanelResponse<EmailData>` with 5-min TTL via `getOrFetch(300_000)`; AUTH_ERROR string preserved in response.error for panel to route to Reconnect state
- `server/routes/email-modify.ts`: POST /api/email/modify with Zod validation; dispatches archive (removeLabelIds:['INBOX']), mark-read (removeLabelIds:['UNREAD']), apply-label (addLabelIds:[labelId]); 400 if apply-label missing labelId
- `server/routes/labels.ts`: GET /api/labels returns user's Gmail labels for the picker via `gmail.users.labels.list`
- `server/app.ts`: All three routes registered alongside existing uptime/agents/notes/auth routes
- Both RED stubs from Plan 01 (`email.test.ts`, `email-modify.test.ts`) are GREEN: 6/6 tests pass; no regression to 190 previously passing tests

## Task Commits

Each task committed atomically:

1. **Task 1: EmailProvider — list + count + auth-error classification** - `0cb3ddf` (feat)
2. **Task 2: Email routes + app.ts registration** - `b2f28ea` (feat)

## Files Created/Modified

- `server/providers/email.ts` — EmailProvider; EmailMessage/EmailData types; emailProvider singleton
- `server/routes/email.ts` — emailRoute; GET /api/email
- `server/routes/email-modify.ts` — emailModifyRoute; POST /api/email/modify with Zod
- `server/routes/labels.ts` — labelsRoute; GET /api/labels
- `server/app.ts` — added emailRoute, emailModifyRoute, labelsRoute imports and registrations
- `server/providers/email.test.ts` — mock constructability fix + DB client mock (3 tests GREEN)
- `server/routes/email-modify.test.ts` — mock constructability fix + DB client mock (3 tests GREEN)

## Decisions Made

- **emailModifyRoute at '/' not '/api':** The test stubs call `emailModifyRoute.fetch(req)` with full URLs like `http://localhost:4000/api/email/modify`. Hono's route.fetch() matches the full URL path, so routes must include `/api` prefix internally. Mounted at `app.route('/')` exactly as authRoute was in Plan 03.

- **DB client mock required in email/email-modify tests:** `getOAuth2Client()` in `oauth.ts` calls `db.select().from(googleTokens).limit(1).get()` when a refresh token is found. Test temp directories don't have a migrated SQLite DB with the `google_tokens` table. Mocking `../db/client.js` prevents this DB access in unit tests without altering the production code path.

- **Arrow → regular function mocks:** Same root cause as Plan 03 deviation 1: vitest 4.x node environment cannot call arrow functions with `new` for class mocks. Both `googleapis.auth.OAuth2` and `@napi-rs/keyring Entry` needed regular function implementations.

- **AUTH_ERROR thrown from fetch(), caught by route:** The provider throws `Error('AUTH_ERROR')` so the route's catch block sets `response.error = 'AUTH_ERROR'`. The panel reads this string to differentiate Reconnect state from generic error state (T-04-16, Pitfall 10).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed vi.fn().mockImplementation arrow function incompatibility with `new` in vitest 4.x**
- **Found during:** Task 1 (first email.test.ts run — "mock did not use 'function' or 'class'")
- **Issue:** RED stubs from Plan 01 used arrow functions in `mockImplementation` for `google.auth.OAuth2` and `@napi-rs/keyring Entry`. Arrow functions cannot be called with `new` in vitest 4.x node environment.
- **Fix:** Changed both mocks to regular function pattern (`function(this: ...) { this.method = vi.fn() }`) in both `email.test.ts` and `email-modify.test.ts`.
- **Files modified:** `server/providers/email.test.ts`, `server/routes/email-modify.test.ts`
- **Commits:** 0cb3ddf (Task 1), b2f28ea (Task 2)

**2. [Rule 2 - Missing] Added DB client mock to prevent unmigrated SQLite access in tests**
- **Found during:** Task 1 (second run — "no such table: google_tokens")
- **Issue:** `getOAuth2Client()` queries the `google_tokens` table to preload cached access tokens. Test temp dirs have no migrated DB. Neither the email.test.ts nor email-modify.test.ts stubs included a `../db/client.js` mock.
- **Fix:** Added `vi.mock('../db/client.js', ...)` with a chainable mock returning `null` from `.get()` — simulates "no cached token row" without hitting SQLite.
- **Files modified:** `server/providers/email.test.ts`, `server/routes/email-modify.test.ts`
- **Commits:** 0cb3ddf (Task 1), b2f28ea (Task 2)

**3. [Rule 1 - Bug] emailModifyRoute uses full /api prefix, mounted at root '/'**
- **Found during:** Task 2 (first email-modify.test.ts run — 404 then 500)
- **Issue:** Test stubs call `emailModifyRoute.fetch(req)` with `http://localhost:4000/api/email/modify`. When the route is defined as `/email/modify` and mounted via `app.route('/api', ...)`, direct `fetch()` calls on the route instance get 404 because Hono doesn't strip the prefix for standalone fetch calls.
- **Fix:** Route defined as `/api/email/modify` internally; `app.ts` mounts via `app.route('/', emailModifyRoute)`. Same pattern as authRoute in Plan 03.
- **Files modified:** `server/routes/email-modify.ts`, `server/app.ts`
- **Commit:** b2f28ea (Task 2)

---

**Total deviations:** 3 auto-fixed (2 bugs + 1 missing critical test infrastructure)
**Impact:** All fixes are in test files and the route mounting pattern; no behavioral change to any existing uptime/agents/notes/auth routes.

## Known Stubs

No unintentional stubs in production code. The following upstream RED stubs from Plan 01 remain intentionally failing (their implementations are in upcoming plans):
- `server/providers/calendar.test.ts` — CL-01 (Plan 04-04 calendar slice — next plan)
- `client/src/components/panels/EmailPanel.test.tsx` — panel states (Plan 04-05)
- `client/src/components/panels/CalendarPanel.test.tsx` — panel states (Plan 04-06)

## Threat Flags

No new network endpoints, auth paths, file access patterns, or schema changes introduced beyond what is specified in the plan's threat model.

**Mitigations implemented:**
- T-04-12: Zod validates `{ id, action enum, labelId? }` at `POST /api/email/modify` entry — unknown actions and `apply-label` without `labelId` return 400
- T-04-13: No email subjects/snippets/senders logged in any code path; error paths log only error type
- T-04-15: All gmail calls server-side only; `PanelResponse` data (no tokens) returned to browser
- T-04-16: AUTH_ERROR classification preserves the error string through the route envelope for panel reconnect routing

## Self-Check

- [ ] `server/providers/email.ts` exists and exports `emailProvider`, `EmailData`, `EmailMessage`
- [ ] `server/routes/email.ts` exists and uses `getOrFetch(300_000)`
- [ ] `server/routes/email-modify.ts` exists with `removeLabelIds: ['INBOX']`, `removeLabelIds: ['UNREAD']`, `addLabelIds`
- [ ] `server/routes/labels.ts` exists and calls `labels.list`
- [ ] `server/app.ts` imports and registers `emailRoute`, `emailModifyRoute`, `labelsRoute`
- [ ] `email.ts` contains `messagesUnread` and does NOT contain `resultSizeEstimate` in logic
- [ ] `email.ts` contains `format: 'METADATA'`
- [ ] `npm test -- --run server/providers/email server/routes/email-modify` passes (6/6)

## Self-Check: PASSED
