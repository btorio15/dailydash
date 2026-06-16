---
phase: 02-uptime-panel
plan: "03"
subsystem: api
tags: [uptimerobot, route, http, bff, tdd, hono, typescript, security]

requires:
  - phase: 02-uptime-panel
    plan: "02"
    provides: uptimeProvider singleton, UptimeData type, getOrFetch(maxAgeMs, lastOpenedAt) signature

provides:
  - uptimeRoute Hono route: GET /api/uptime returning PanelResponse<UptimeData>
  - lastOpenedAt query param validation (ISO 8601, NaN-fallback to null)
  - BFF seam between browser and UptimeRobot — browser's only path to uptime data
  - 9 Wave 0 integration tests covering envelope, validation, config state, error surfacing, leakage guard

affects:
  - 02-04-PLAN (client hook fetches /api/uptime and consumes PanelResponse<UptimeData>)
  - 02-05-PLAN (UptimePanel renders data from this endpoint)

tech-stack:
  added: []
  patterns:
    - "Named Hono route export: export const uptimeRoute = new Hono()"
    - "PanelResponse<TData> envelope: { data, lastFetchedAt, error } — uniform error handling"
    - "lastOpenedAt validation via new Date(raw).getTime() NaN check — V5 input validation"
    - "Route calls getOrFetch(60_000) never fetch() directly — UP-03 cache + rate-limit safety (T-02-07)"
    - "Error catch: err.message only, never api key string (T-02-06)"
    - "Test: res.json() as PanelResponse<UptimeData> for strict TypeScript type assertions"

key-files:
  created:
    - server/routes/uptime.ts
    - server/routes/uptime.test.ts
  modified:
    - server/app.ts

key-decisions:
  - "Route calls getOrFetch(60_000) not fetch() — preserves UP-03 cache; repeated polls never exceed 10 req/min limit"
  - "lastOpenedAt always sourced from query param, never re-read from state.json — avoids race with /api/load write (Pitfall 2)"
  - "Invalid lastOpenedAt falls back to null (pass-through to provider) rather than 400 — maintains availability for corrupted client state"
  - "Test file uses typed cast (res.json() as UptimeBody) to satisfy TypeScript strict mode in tsc build check"

metrics:
  duration: 8min
  completed: "2026-06-16"
  tasks: 2
  files_modified: 3
---

# Phase 2 Plan 03: GET /api/uptime Route — HTTP Layer for UptimeProvider

**Hono route exposing uptimeProvider over HTTP as GET /api/uptime — returns PanelResponse envelope, validates lastOpenedAt via NaN check (null fallback), surfaces config state for missing key, never leaks api key, and enforces 60s cache via getOrFetch(60_000).**

## Performance

- **Duration:** ~8 min
- **Started:** 2026-06-16T21:48:32Z
- **Completed:** 2026-06-16T21:56:00Z
- **Tasks:** 2 (TDD: RED + GREEN)
- **Files modified:** 3

## Accomplishments

- Created `server/routes/uptime.ts` — `uptimeRoute` Hono route exporting the BFF seam
- `GET /api/uptime` returns `PanelResponse<UptimeData>` envelope with uniform `data/lastFetchedAt/error` shape
- lastOpenedAt query param validated with `new Date(raw).getTime()` NaN check — invalid → null (V5 ASVS input validation, T-02-05)
- Provider called via `getOrFetch(60_000)` — never `fetch()` directly, so cache and rate-limit contract (UP-03) is enforced at the HTTP layer
- `data.lastOpenedAt` echoed from query param, never re-read from state.json (Pitfall 2)
- Provider errors caught; only `err.message` surfaced — api key never appears in response body (T-02-06)
- Config state (no api key): returns `error: null`, `data.monitors: []` (D-10) — not treated as an error
- Registered `uptimeRoute` in `server/app.ts` additively alongside `loadRoute` and `statusRoute`
- 9 Wave 0 integration tests all green; full 64-test suite passes with no regressions
- `npm run build` (tsc + vite) passes clean

## Task Commits

Each task committed atomically:

1. **Task 1: Write Wave 0 route tests (RED)** — `e200624` (test)
2. **Task 2: Implement uptimeRoute + register in app.ts (GREEN)** — `c8eca0d` (feat)

_TDD cycle: RED (9 tests fail with 404 — route not registered) → GREEN (all 9 pass)_

## Files Created/Modified

- `server/routes/uptime.ts` — `uptimeRoute` Hono route; GET /api/uptime; lastOpenedAt validation; getOrFetch(60_000); error catch
- `server/routes/uptime.test.ts` — 9 integration tests: envelope shape, lastOpenedAt echo, invalid/missing param fallback, no-key config state, fetch rejection, non-ok HTTP, 2x leakage guard
- `server/app.ts` — additive: `import { uptimeRoute }` + `app.route('/api', uptimeRoute)` alongside existing routes

## Decisions Made

- Route uses `getOrFetch(60_000)` not `fetch()` directly — ensures repeated browser polls hit the in-memory cache and cannot exceed UptimeRobot's 10 req/min free-plan limit (UP-03 / T-02-07)
- Invalid `lastOpenedAt` falls back to `null` (no 400 response) — maintains availability when the client sends a corrupted or missing value; the provider already handles `null` gracefully
- Error serialization uses `err instanceof Error ? err.message : 'Unknown error'` — matches the provider's own safety pattern and prevents key leakage even if an unexpected error carries the key in its message field

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] TypeScript strict type cast on res.json()**
- **Found during:** Task 2 (npm run build check)
- **Issue:** `res.json()` returns `unknown` in TypeScript; accessing `.data`, `.error` etc. caused `TS18046` errors; `Object.keys(body)` caused `TS2769` overload mismatch
- **Fix:** Added `import type { PanelResponse }` and `import type { UptimeData }` to test file; typed `body` as `UptimeBody = PanelResponse<UptimeData>` via cast `await res.json() as UptimeBody`; updated optional chaining on nullable `body.data?.lastOpenedAt` and `body.error ?? ''` to satisfy strict checks
- **Files modified:** `server/routes/uptime.test.ts`
- **Commit:** `c8eca0d` (included in GREEN commit)

## Threat Mitigations Implemented

| Threat | Mitigation |
|--------|------------|
| T-02-05 (Tampering — lastOpenedAt) | `new Date(raw).getTime()` NaN check; invalid → null; never thrown, never used unsanitized |
| T-02-06 (Info Disclosure — api key in response) | Only `err.message` in error; provider already strips key; Wave 0 test asserts key absent from serialized body |
| T-02-07 (DoS — unthrottled UptimeRobot calls) | Route calls `getOrFetch(60_000)` exclusively; never calls `provider.fetch()` directly |
| T-02-SC (Supply chain) | No new packages installed |

## Known Stubs

None — route is fully wired to `uptimeProvider.getOrFetch(60_000)` with no hardcoded/placeholder data.

## Self-Check: PASSED

| Check | Result |
|-------|--------|
| `server/routes/uptime.ts` | FOUND |
| `server/routes/uptime.test.ts` | FOUND |
| `server/app.ts` contains `uptimeRoute` | FOUND |
| `.planning/phases/02-uptime-panel/02-03-SUMMARY.md` | FOUND |
| Commit `e200624` (test RED) | FOUND |
| Commit `c8eca0d` (feat GREEN) | FOUND |
| Route tests (9) | PASS |
| Full suite (64 tests, 7 files) | PASS |
| `npm run build` (tsc + vite) | PASS |
