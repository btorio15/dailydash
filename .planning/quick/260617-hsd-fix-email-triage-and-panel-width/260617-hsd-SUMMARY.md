---
phase: quick-260617-hsd
plan: 01
subsystem: email
tags: [bug-fix, cache, css-grid, email-triage]
dependency_graph:
  requires: []
  provides: [server-cache-invalidation-on-triage, email-panel-no-overflow]
  affects: [server/providers/email.ts, server/routes/email-modify.ts, client/src/components/panels/EmailPanel.tsx, client/src/components/layout/DashboardGrid.module.css]
tech_stack:
  added: []
  patterns: [cache-invalidation-on-mutation, css-grid-min-width-zero]
key_files:
  created: []
  modified:
    - server/providers/email.ts
    - server/routes/email-modify.ts
    - server/providers/email.test.ts
    - client/src/components/layout/DashboardGrid.module.css
    - client/src/components/panels/EmailPanel.tsx
decisions:
  - "invalidate() called once after the action if/else block (not inside each branch) so all three triage actions bust the cache with one call"
  - "min-width: 0 added to all panel grid-item classes (not just Email) to prevent any panel from triggering the same overflow bug in future"
metrics:
  duration: "~8 minutes"
  completed: "2026-06-17T18:52:47Z"
---

# Phase quick-260617-hsd Plan 01: Fix Email Triage Cache Staleness and Panel Grid Overflow Summary

**One-liner:** Cache-bust on triage via `EmailProvider.invalidate()` wired into email-modify route, plus `min-width: 0` grid-item fix and sender-span ellipsis safety to stop email panel blowout.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Bust server email cache on triage | 4542e3e | server/providers/email.ts, server/routes/email-modify.ts, server/providers/email.test.ts |
| 2 | Fix email panel grid overflow | 5be89d5 | client/src/components/layout/DashboardGrid.module.css, client/src/components/panels/EmailPanel.tsx |

## What Was Built

**Task 1 — Cache invalidation on triage:**
- Added `EmailProvider.invalidate()` that sets `this.cachedData = null` and `this.lastFetchedAt = null`, mirroring the CR-02 auth-error path.
- Added `import { emailProvider } from '../providers/email.js'` to `email-modify.ts` and called `emailProvider.invalidate()` after the action if/else block succeeds, before `return c.json({ ok: true })`. Failed modifies (caught exceptions) do not bust the cache.
- Added two new unit tests in `email.test.ts`: one verifies `lastFetchedAt` is null after invalidation, one verifies `getOrFetch` re-invokes the Gmail API (returning a changed `unreadCount`) after invalidation instead of serving the stale snapshot.

**Task 2 — Grid overflow fix:**
- Added `min-width: 0` alongside the existing `min-height: 0` in all three panel grid-item rule sets in `DashboardGrid.module.css` (`.panelUptime`, `.panelEmail`, and the five-panel grouped rule). This overrides the CSS grid default `min-width: auto` so `1fr` columns can shrink below `white-space: nowrap` email rows' min-content width.
- Added `minWidth: 0` to the sender-name span's inline style in `EmailPanel.tsx` (the span with `flex: '1 1 0'`), matching the pattern already used on subject/snippet spans, so long sender names truncate with ellipsis instead of forcing the row wider.

## Verification

- Full test suite: **228 tests passed** (226 baseline + 2 new `invalidate()` tests).
- `grep -c 'min-width: 0' DashboardGrid.module.css` → 3 (one per rule set).
- `grep -q 'minWidth: 0' EmailPanel.tsx` → found.
- `email.test.ts` 6/6 pass; `EmailPanel.test.tsx` 4/4 pass.

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None.

## Threat Flags

None — changes are internal cache management and CSS/style properties with no new network endpoints or auth paths.

## Self-Check: PASSED

- `server/providers/email.ts` — contains `invalidate()` method: confirmed.
- `server/routes/email-modify.ts` — imports `emailProvider` and calls `emailProvider.invalidate()`: confirmed.
- `server/providers/email.test.ts` — new `EM-03/04/05` describe block present: confirmed.
- `DashboardGrid.module.css` — 3 occurrences of `min-width: 0`: confirmed.
- `EmailPanel.tsx` — `minWidth: 0` on sender-name span: confirmed.
- Commits `4542e3e` and `5be89d5` exist in git log: confirmed.
- 228 tests pass: confirmed.
