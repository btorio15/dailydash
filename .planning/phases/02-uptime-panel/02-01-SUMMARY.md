---
phase: 02-uptime-panel
plan: 01
subsystem: ui
tags: [formatting, utilities, typescript, vitest, tdd]

# Dependency graph
requires:
  - phase: 01-foundation-design-system
    provides: "Vitest test infrastructure, jsdom environment via environmentMatchGlobs, utils.ts utility pattern"
provides:
  - "formatDuration(seconds): string — pure function for digest outage durations"
  - "formatRecoveryTime(unixSeconds): string — pure function for 12-hour recovery time"
  - "formatLastUpdated(isoString): string — pure function for panel caption 'Updated Nm ago'"
affects:
  - "02-05-PLAN.md (PanelShell consumes formatLastUpdated for caption row)"
  - "02-04-PLAN.md (UptimePanel consumes formatDuration + formatRecoveryTime for digest entries)"

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Pure utility module at client/src/lib/*.ts — named exports, no React/framework imports"
    - "TDD RED/GREEN cycle: test file committed first, fails, then implementation committed"

key-files:
  created:
    - "client/src/lib/format.ts"
    - "client/src/lib/format.test.ts"
  modified: []

key-decisions:
  - "formatDuration uses Math.round(seconds/60) for minutes (not Math.floor) — rounds 30s remainder correctly"
  - "formatRecoveryTime handles both midnight (h=0) and noon (h=12) via h%12===0 → 12"
  - "formatLastUpdated treats both null and < 60s as 'Updated just now' per UI-SPEC D-11 locked copy"

patterns-established:
  - "format.ts utility style: plain TypeScript, named exports, no React imports — matches utils.ts"

requirements-completed: [UX-02]

# Metrics
duration: 6min
completed: 2026-06-16
---

# Phase 2 Plan 01: Format Utilities Summary

**Three pure formatting utilities for locked UI-SPEC copy strings: relative timestamps, outage durations, and 12-hour recovery times — all Wave 0 tests passing (17/17).**

## Performance

- **Duration:** 6 min
- **Started:** 2026-06-16T21:33:34Z
- **Completed:** 2026-06-16T21:39:34Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- Created `client/src/lib/format.ts` with three pure, framework-free utilities matching the exact interface signatures specified in the plan
- Created `client/src/lib/format.test.ts` with 17 Wave 0 unit tests covering all locked UI-SPEC output strings per D-11
- All 40 tests pass (23 pre-existing Phase 1 tests + 17 new format tests)
- TDD RED/GREEN cycle executed correctly: test committed failing first, then implementation committed passing

## Task Commits

Each task was committed atomically:

1. **Task 1: Write Wave 0 format tests (RED)** - `ece0835` (test)
2. **Task 2: Implement format.ts (GREEN)** - `1fef3fe` (feat)

## Files Created/Modified

- `client/src/lib/format.test.ts` - 17 unit tests for formatDuration, formatRecoveryTime, formatLastUpdated
- `client/src/lib/format.ts` - Three pure export functions, no framework dependencies

## Decisions Made

- `formatDuration` uses `Math.round(seconds/60)` not `Math.floor` — rounds 90-second spans to "2 min" naturally, consistent with how durations are typically reported
- `formatRecoveryTime` handles midnight and noon via `h % 12 === 0 ? 12 : h % 12` — both edge cases verified in test suite
- `formatLastUpdated` treats null and < 60s as identical ("Updated just now") per locked UI-SPEC D-11 copy — no "just added" or other paraphrase

## Deviations from Plan

None — plan executed exactly as written. The only environmental issue was missing `node_modules` in the fresh worktree (requires `npm ci` at root, server/, and client/ directories), which was resolved automatically without impacting the plan's deliverables.

## Issues Encountered

- Fresh git worktree spawned without `node_modules` at root, `server/`, or `client/` levels. Required `npm ci` in all three directories before tests could run. This is expected behavior for fresh worktrees and not a project issue — server and client have their own `package.json` + `package-lock.json` files.

## User Setup Required

None — no external service configuration required. Pure utility functions with no external dependencies.

## Next Phase Readiness

- `formatDuration`, `formatRecoveryTime`, `formatLastUpdated` are exported and ready for import by Plans 02-04 (UptimePanel) and 02-05 (PanelShell caption row)
- No blockers — fully tested, pure functions with locked output strings

## Known Stubs

None — all three functions produce real output for valid inputs. No hardcoded placeholders, no empty returns.

## Threat Flags

None — this plan creates no network endpoints, auth paths, file access patterns, or schema changes. Pure client-side formatting utilities operating on values already in the browser.

---

## Self-Check: PASSED

- [x] `client/src/lib/format.ts` exists
- [x] `client/src/lib/format.test.ts` exists
- [x] Commit `ece0835` exists (test RED)
- [x] Commit `1fef3fe` exists (feat GREEN)
- [x] All 17 format tests pass
- [x] Full suite 40/40 tests pass, no regressions

---
*Phase: 02-uptime-panel*
*Completed: 2026-06-16*
