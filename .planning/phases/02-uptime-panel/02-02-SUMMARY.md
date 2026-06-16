---
phase: 02-uptime-panel
plan: "02"
subsystem: api
tags: [uptimerobot, provider, cache, digest, tdd, hono, typescript]

requires:
  - phase: 01-foundation-design-system
    provides: PanelProvider<TData> contract (types.ts), loadSecrets() (loader.ts), vitest config with environmentMatchGlobs

provides:
  - UptimeProvider class implementing PanelProvider<UptimeData>
  - uptimeProvider singleton export
  - UptimeData, UptimeMonitor, DigestEntry type definitions
  - Wave 0 unit tests for UP-01, UP-02, UP-03 (15 tests, all green)

affects: [02-03-PLAN (route wraps uptimeProvider), 02-04-PLAN (hook shape depends on UptimeData), 02-05-PLAN (panel consumes UptimeData)]

tech-stack:
  added: []
  patterns:
    - "UptimeProvider implements PanelProvider<UptimeData> — first concrete provider for Phase 1 contract"
    - "buildDigest algorithm: iterate logs newest-first, break early, type=1-only duration, D-04 fallback synthesis"
    - "toDisplayStatus: status 8 (seems down) maps to 'down' — same as status 9"
    - "sortMonitors: stable STATUS_PRIORITY sort preserving API order within groups"
    - "getOrFetch(maxAgeMs, lastOpenedAt): in-memory cache with Date.now() comparison"
    - "Singleton export pattern: export const uptimeProvider = new UptimeProvider()"

key-files:
  created:
    - server/providers/uptime.ts
    - server/providers/uptime.test.ts
  modified: []

key-decisions:
  - "fetch() accepts lastOpenedAt parameter (not re-read from state.json) — digest computes against the passed-in value; matches Pitfall 2 avoidance"
  - "getOrFetch() signature extended with lastOpenedAt param vs. PanelProvider contract's getOrFetch(maxAgeMs) — uptime digest requires this value at compute time, not storage time"
  - "buildDigest processes all monitors then applies D-04 check per monitor — ensures ongoing outages started before window are always surfaced"
  - "type=2 log duration intentionally unused — only type=1 duration represents downtime (Pitfall 3)"
  - "logs_start_date/logs_end_date explicitly excluded from URLSearchParams — free-plan safety (Pitfall 1)"
  - "Error messages use only HTTP status code or json.error?.message — api key never interpolated (T-02-02)"

patterns-established:
  - "Provider TDD: RED (failing import) → GREEN (all 15 pass); no refactor needed"
  - "vi.stubGlobal('fetch', vi.fn()) for UptimeRobot API mocking in server tests"
  - "vi.useFakeTimers() + vi.setSystemTime() for deterministic 'now' in digest + cache assertions"
  - "Dynamic import (await import('./uptime.js')) after env set, with vi.resetModules() in beforeEach/afterEach"

requirements-completed: [UP-01, UP-02, UP-03]

duration: 25min
completed: 2026-06-16
---

# Phase 2 Plan 02: UptimeProvider — Status Mapping, Digest Algorithm, Sort, and Cache

**UptimeProvider with free-plan-safe getMonitors POST, type=1-only digest algorithm (including D-04 ongoing-before-window edge case), down-first stable sort, and 60s in-memory getOrFetch cache — proven by 15 Wave 0 unit tests.**

## Performance

- **Duration:** ~25 min
- **Started:** 2026-06-16T15:33:00Z
- **Completed:** 2026-06-16T15:41:00Z
- **Tasks:** 2 (TDD: RED + GREEN)
- **Files modified:** 2

## Accomplishments

- Implemented `UptimeProvider` as the first concrete `PanelProvider<UptimeData>` against the Phase 1 contract
- `buildDigest` algorithm correctly handles all edge cases: recovered outages, ongoing in-window, D-04 (ongoing outage started before window), clean session, most-recent-first sort
- Status code mapping includes Pitfall 5 (status 8 → 'down', not 'unknown')
- All 15 Wave 0 unit tests green; full 38-test suite passes with no Phase 1 regressions
- Secret-leakage guard verified by test: API key never appears in UptimeData or error messages

## Task Commits

Each task was committed atomically:

1. **Baseline: restore Phase 1 codebase in worktree** - `75d41cf` (chore)
2. **Task 1: Write Wave 0 provider tests (RED)** - `9f1f6bd` (test)
3. **Task 2: Implement UptimeProvider (GREEN)** - `4f20521` (feat)

_TDD cycle: RED (import fails — uptime.ts missing) → GREEN (all 15 pass)_

## Files Created/Modified

- `server/providers/uptime.ts` — `UptimeProvider` class + `uptimeProvider` singleton + `UptimeData`, `UptimeMonitor`, `DigestEntry` types
- `server/providers/uptime.test.ts` — 15 unit tests covering UP-01/02/03 behaviors, D-04 edge case, cache TTL, no-key sentinel, secret leakage guard

## Decisions Made

- `fetch()` accepts `lastOpenedAt: string | null` as a parameter rather than reading state.json — digest computation requires the previous session value (which the route already has from the client); re-reading state.json would race with the /api/load write (Pitfall 2)
- `getOrFetch()` extends the `PanelProvider` contract signature with `lastOpenedAt` parameter — the route passes this through, the cache check uses Date.now() comparison only, so `lastOpenedAt` only affects the fresh fetch
- D-04 implemented as a post-loop monitor scan: after processing all in-window logs, any monitor with status 8/9 and no ongoing entry in the digest gets a synthesized "ongoing" entry using the most recent type=1 log's datetime
- `logs_start_date`/`logs_end_date` explicitly absent from URLSearchParams (only in comments as warnings) — free-plan safe by construction

## Deviations from Plan

None — plan executed exactly as specified.

## Threat Flags

No new threat surface introduced beyond what the plan's threat model covers. The following mitigations from the threat register are implemented:

| Threat | Mitigation in Code |
|--------|-------------------|
| T-02-02 (key leakage) | Key read via `loadSecrets()` only; `UptimeData` has no key field; error strings use HTTP status / `json.error?.message` only; test asserts key absent from serialized output |
| T-02-03 (untrusted response) | `res.ok` + `json.stat === 'ok'` gated before use; only type=1 log duration consumed; `logs ?? []` defensive null guard |
| T-02-04 (429 DoS) | 60s `getOrFetch` cache bounds actual API calls to ≤1/min; 429 surfaces distinct error message without retry loop |
| T-02-SC (supply chain) | No new packages installed in this plan |

## Self-Check: PASSED

| Check | Result |
|-------|--------|
| `server/providers/uptime.ts` | FOUND |
| `server/providers/uptime.test.ts` | FOUND |
| `.planning/phases/02-uptime-panel/02-02-SUMMARY.md` | FOUND |
| Commit `9f1f6bd` (test RED) | FOUND |
| Commit `4f20521` (feat GREEN) | FOUND |
| All 15 provider tests | PASS |
| Full 38-test suite | PASS (no regressions) |
