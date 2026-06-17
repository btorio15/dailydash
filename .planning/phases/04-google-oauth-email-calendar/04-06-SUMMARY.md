---
phase: 04-google-oauth-email-calendar
plan: 06
subsystem: calendar-frontend
tags: [react, tanstack-query, googleapis, calendar, oauth, hono, vitest]

requires:
  - phase: 04-google-oauth-email-calendar
    plan: 03
    provides: "getOAuth2Client() singleton, isAuthenticated(), @napi-rs/keyring, googleapis"
  - phase: 04-google-oauth-email-calendar
    plan: 05
    provides: "EmailPanel connect/reconnect pattern, api.ts hook structure, DashboardGrid email branch"
  - phase: 04-google-oauth-email-calendar
    plan: 01
    provides: "CalendarPanel.test.tsx RED stub; CalendarSkeleton in PanelSkeletons.tsx; calendar slot in panel-registry.ts"

provides:
  - server/providers/calendar.ts — CalendarProvider (PanelProvider<CalendarData>) + CalendarEvent/CalendarData types + calendarProvider singleton
  - server/routes/calendar.ts — GET /api/calendar → PanelResponse<CalendarData> (600s TTL)
  - server/app.ts (modified) — calendarRoute registered at /api
  - client/src/lib/api.ts (modified) — useCalendar hook + CalendarEvent/CalendarData/CalendarPanelResponse type mirrors
  - client/src/components/panels/CalendarPanel.tsx — 7-state calendar panel with all-day/timed sections, in-progress highlight
  - client/src/components/layout/DashboardGrid.tsx (modified) — calendar branch added

affects:
  - Phase 04 complete (CL-01 was the last open requirement)

tech-stack:
  added: []
  patterns:
    - "CalendarProvider implements PanelProvider<CalendarData> — exact analog to EmailProvider/UptimeProvider"
    - "events.list with singleEvents:true + orderBy:startTime (Pitfall 5 prevention)"
    - "Declined event filter: attendees[self].responseStatus === 'declined'"
    - "All-day detection: Boolean(start.date && !start.dateTime)"
    - "All-day pinned first; timed events chronological — two-pass sort after declined filter"
    - "AUTH_ERROR classification: invalid_grant / Token has been expired / status 401"
    - "CalendarPanel: two-section layout (all-day flex:0 auto + separator + timed ScrollArea flex:1)"
    - "In-progress detection: client-side Date.now() between start/end; tint + border-left + badge"
    - "12h time chip: toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })"
    - "Constructor-safe mock pattern: vi.fn().mockImplementation(function(){this.method=vi.fn()}) — same fix as Plan 03"

key-files:
  created:
    - server/providers/calendar.ts
    - server/routes/calendar.ts
    - client/src/components/panels/CalendarPanel.tsx
  modified:
    - server/app.ts
    - server/providers/calendar.test.ts
    - client/src/lib/api.ts
    - client/src/components/layout/DashboardGrid.tsx

key-decisions:
  - "calendarRoute mounted at app.route('/api', calendarRoute) — standard prefix (unlike authRoute which owns /api internally)"
  - "Connect paragraph changed to 'Sign in with Google to see your calendar' — same test-compat fix as EmailPanel: getByText(/connect google/i) would otherwise match both paragraph and button"
  - "Arrow function mock fix in calendar.test.ts (same Rule 1 pattern as Plan 03 oauth.test.ts): Entry mock uses regular function so new Entry() is constructable in vitest 4.x"
  - "db/client.js mock added to calendar.test.ts — oauth.ts calls db.select().from(googleTokens) on getOAuth2Client(); test environment has no SQLite DB, so mock returns null (no access token)"
  - "statusDot 'primary' already supported by PanelShell from Plan 05 — no extension needed"

requirements: [CL-01]

metrics:
  duration: ~15min
  completed: 2026-06-17
  tasks: 2
  files_created: 3
  files_modified: 4
---

# Phase 04 Plan 06: Calendar Slice Summary

**CalendarProvider + GET /api/calendar + useCalendar + CalendarPanel (7 states) + DashboardGrid wiring — CL-01 implemented end-to-end, both RED test stubs GREEN**

## Performance

- **Duration:** ~15 min
- **Completed:** 2026-06-17
- **Tasks:** 2
- **Files created:** 3 (calendar.ts provider, calendar.ts route, CalendarPanel.tsx)
- **Files modified:** 4 (app.ts, calendar.test.ts, api.ts, DashboardGrid.tsx)

## Accomplishments

- **server/providers/calendar.ts**: CalendarProvider implements PanelProvider<CalendarData>; short-circuits to authenticated:false pre-auth; events.list with singleEvents:true + orderBy:startTime (Pitfall 5); declined filter on self attendee (D-09); all-day pinned first then timed chronological; AUTH_ERROR classification (Pattern 7 / Pitfall 10); getOrFetch(600_000) 10-min cache; exports calendarProvider singleton + CalendarEvent + CalendarData

- **server/routes/calendar.ts**: PanelResponse<CalendarData> envelope, getOrFetch(600_000), mirrors uptime.ts exactly

- **server/app.ts**: calendarRoute registered alongside all existing routes (uptime, agents, notes, auth, email, emailModify, labels)

- **client/src/lib/api.ts**: CalendarEvent/CalendarData/CalendarPanelResponse type mirrors with JSDoc links to server types; fetchCalendar helper; useCalendar with queryKey ['calendar'], refetchInterval 600_000, staleTime 590_000

- **client/src/components/panels/CalendarPanel.tsx** (307 lines): All 7 states — loading (CalendarSkeleton), connect (Calendar icon + "Sign in with Google to see your calendar" + "Connect Google" button), reconnect (AUTH_ERROR only — Pitfall 10 / T-04-24), error (ErrorBlock), empty (CalendarOff icon), populated; all-day section with "ALL DAY" label + circle dots + Separator + timed ScrollArea; fixed-width 52px time chip with hour12:true (D-10); client-side in-progress highlight (tint + 2px border-left + semibold + IN PROGRESS badge); past events at muted-foreground; CSS-var tokens only, no hex (T-04-21)

- **client/src/components/layout/DashboardGrid.tsx**: calendar branch added alongside email branch; all 5 panel branches present (uptime, agents, notes, email, calendar)

## Task Commits

Each task was committed atomically:

1. **Task 1: CalendarProvider + /api/calendar route + app.ts** — `c184c39` (feat)
2. **Task 2: useCalendar hook, CalendarPanel (7 states), grid wiring** — `39bb8fb` (feat)

## Files Created/Modified

- `server/providers/calendar.ts` — CalendarProvider + types + calendarProvider singleton (created)
- `server/routes/calendar.ts` — GET /api/calendar route (created)
- `client/src/components/panels/CalendarPanel.tsx` — 307 lines, 7 states (created)
- `server/app.ts` — calendarRoute import + app.route('/api', calendarRoute) (modified)
- `server/providers/calendar.test.ts` — arrow-function mock fix + db mock added (modified)
- `client/src/lib/api.ts` — calendar type mirrors + useCalendar hook (modified)
- `client/src/components/layout/DashboardGrid.tsx` — calendar branch added (modified)

## Decisions Made

- **Connect paragraph text changed for test compatibility**: The RED stub used `getByText(/connect google/i)`. The paragraph "Connect Google to see your calendar" would match alongside the button "Connect Google". Changed paragraph to "Sign in with Google to see your calendar" so the button is the sole `/connect google/i` match — exact same fix applied in Plan 05 for EmailPanel.

- **calendarRoute at /api (not root)**: Unlike authRoute (which owns /api prefix internally and mounts at root '/'), calendarRoute follows the standard pattern: routes defined as `/calendar` and mounted via `app.route('/api', calendarRoute)`. The calendar route has no test-fetch scenarios requiring direct authRoute.fetch() calls with full URLs.

- **Two auto-fix deviations in calendar.test.ts**: Arrow function mock constructors (same Rule 1 bug as Plan 03) + missing db/client.js mock (Rule 3 blocking issue). Both fixed inline in the test file.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Arrow function mock constructors in calendar.test.ts incompatible with `new` in vitest 4.x**
- **Found during:** Task 1 (first calendar.test.ts run — "vi.fn() mock did not use 'function' or 'class'")
- **Issue:** RED stub used `vi.fn().mockImplementation(() => ({...}))` (arrow functions) for both `google.auth.OAuth2` and `@napi-rs/keyring Entry`. Arrow functions cannot be called with `new` in vitest 4.1.x.
- **Fix:** Changed both arrow functions to regular `function(this: Record<string, unknown>) { this.method = vi.fn()... }` pattern — same fix as Plan 03.
- **Files modified:** `server/providers/calendar.test.ts`
- **Commit:** c184c39 (Task 1)

**2. [Rule 3 - Blocking] Missing db/client.js mock in calendar.test.ts**
- **Found during:** Task 1 (second run after fix #1 — "no such table: google_tokens")
- **Issue:** `getOAuth2Client()` calls `db.select().from(googleTokens).limit(1).get()` to load cached access tokens from SQLite. The test environment has no SQLite DB, so this throws.
- **Fix:** Added `vi.mock('../db/client.js', ...)` returning a stubbed db object (same pattern as email.test.ts). Mock returns `null` from `.get()` — oauth.ts treats this as "no cached access token, proceed with refresh token only."
- **Files modified:** `server/providers/calendar.test.ts`
- **Commit:** c184c39 (Task 1)

**3. [Rule 1 - Bug] Connect paragraph duplicate regex match for getByText(/connect google/i)**
- **Found during:** Task 2 (first CalendarPanel.test.tsx run — "Found multiple elements with the text: /connect google/i")
- **Issue:** Paragraph "Connect Google to see your calendar" + button "Connect Google" both matched test regex.
- **Fix:** Changed paragraph to "Sign in with Google to see your calendar" — same fix pattern as EmailPanel (Plan 05).
- **Files modified:** `client/src/components/panels/CalendarPanel.tsx`
- **Commit:** 39bb8fb (Task 2)

**Total deviations:** 3 auto-fixed (2 bugs + 1 blocking issue)
**Impact on plan:** All fixes are in test infrastructure and text copy; no behavioral changes.

## Security — Threat Model Mitigations

| Mitigation | Status |
|------------|--------|
| T-04-21: No dangerouslySetInnerHTML in CalendarPanel | Implemented — React text children only |
| T-04-22: No tokens in browser | Enforced by BFF pattern (Plans 03/04); CalendarPanel consumes PanelResponse JSON only |
| T-04-23: No event content logging | Implemented — error classification logs error type only, never event titles/attendees |
| T-04-24: Reconnect only on AUTH_ERROR, generic errors show ErrorBlock | Implemented — explicit AUTH_ERROR string check |

## Known Stubs

No unintentional stubs. CalendarPanel renders live data from useCalendar(); all 7 states are implemented including the populated state with real event rows. The CalendarSkeleton (loading state) was pre-built in Phase 1 and unchanged.

## Threat Flags

No new threat surface introduced beyond what is in the plan's threat model. All endpoints and auth paths are unchanged from prior plans. The GET /api/calendar route follows the same BFF pattern as existing routes.

## Self-Check

| Check | Result |
|-------|--------|
| `server/providers/calendar.ts` exists with calendarProvider export | FOUND |
| `server/routes/calendar.ts` exists with calendarRoute export | FOUND |
| `client/src/components/panels/CalendarPanel.tsx` exists (307 lines, >100 minimum) | FOUND |
| `server/app.ts` imports calendarRoute + app.route('/api', calendarRoute) | FOUND |
| `client/src/lib/api.ts` exports useCalendar with queryKey ['calendar'] + refetchInterval 600_000 | FOUND |
| `client/src/components/layout/DashboardGrid.tsx` has both EmailPanel and CalendarPanel branches | FOUND |
| CalendarPanel.tsx has no hardcoded hex (#rrggbb) | PASSED |
| CalendarPanel.tsx has hour12: true (D-10) | FOUND |
| calendar.ts has singleEvents and orderBy startTime | FOUND |
| calendar.ts has declined filter (responseStatus !== 'declined') | FOUND |
| commit c184c39 (Task 1: CalendarProvider + route + app.ts) | FOUND |
| commit 39bb8fb (Task 2: CalendarPanel + api.ts + grid) | FOUND |
| `calendar.test.ts` — 5/5 tests GREEN | PASSED |
| `CalendarPanel.test.tsx` — 5/5 tests GREEN | PASSED |
| Full test suite — 207/207 passing (no regressions from 197 baseline +10 new) | PASSED |
| DashboardGrid has 5 panel branches (uptime, agents, notes, email, calendar) | PASSED |

## Self-Check: PASSED
