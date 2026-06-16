---
phase: 02-uptime-panel
plan: "05"
subsystem: client/ui
tags: [uptime-panel, react-component, tdd, ux, animation]
dependency_graph:
  requires: ["02-01", "02-04"]
  provides: ["UptimePanel component", "PanelShell live props", "uptime grid slot wired"]
  affects: ["client/src/components/panels/", "client/src/components/layout/DashboardGrid.tsx"]
tech_stack:
  added:
    - "@testing-library/user-event@14.6.1 (devDep, for refresh-click test)"
    - "@radix-ui/react-scroll-area (root devDep, for test dedupe fix)"
    - "@radix-ui/react-separator (root devDep, for test dedupe fix)"
    - "@radix-ui/react-tooltip (root devDep, for test dedupe fix)"
  patterns:
    - "TDD RED/GREEN cycle for UptimePanel (vi.mock hook, state branching tests)"
    - "Radix UI root-level dedupe in vitest.config.ts (same fix as prior panels)"
key_files:
  created:
    - client/src/components/panels/UptimePanel.tsx
    - client/src/components/panels/UptimePanel.test.tsx
  modified:
    - client/src/components/panels/PanelShell.tsx
    - client/src/components/layout/DashboardGrid.tsx
    - client/src/components/layout/DashboardGrid.test.tsx
    - client/src/lib/api.ts
    - vitest.config.ts
    - package.json / package-lock.json
decisions:
  - "UptimePanel.tsx uses conditional branching (not unmounting) for all 6 states — PanelShell always renders"
  - "DashboardGrid test updated to wrap with QueryClientProvider; UptimePanel.test.tsx mocks useUptime entirely"
  - "UptimeDigestEntry client type corrected to match server DigestEntry shape (Rule 1 fix)"
metrics:
  duration: "~25 minutes"
  completed: "2026-06-16"
  tasks_completed: 3
  files_changed: 8
---

# Phase 2 Plan 05: UptimePanel Component + Grid Wiring Summary

**One-liner:** Live uptime panel with two-section layout (SINCE LAST OPEN digest + MONITORS list), six UI-SPEC states, and manual refresh wired into the dashboard grid slot.

---

## What Was Built

### Task 1 — Extend PanelShell + Write Failing Tests (TDD RED)

Extended `PanelShell.tsx` with four optional props (all backward-compatible, no existing callers broken):
- `isFetching?: boolean` — drives RefreshIcon CSS spin animation
- `onRefresh?: () => void` — wired to the refresh button's `onClick`
- `lastFetchedAt?: string | null` — replaces hard-coded "Updated just now" with `formatLastUpdated()`
- `statusDot?: 'up'|'down'|'paused'|'unknown'` — drives caption dot `background: var(--status-*)`

Created `UptimePanel.test.tsx` with 8 tests (UX-01: loading/error/config/empty/populated; UX-03: refresh click). Tests failed in RED because `UptimePanel.tsx` did not yet exist.

### Task 2 — Implement UptimePanel (TDD GREEN)

Created `UptimePanel.tsx` (315 lines) implementing all 6 UI-SPEC panel states:

1. **Loading** — renders `<UptimeSkeleton />` when `isLoading` is true
2. **Refresh** — `opacity: 0.6` fade on content during background `isFetching`
3. **Error** — `AlertCircle + "Could not load UPTIME" + Retry Connection` button
4. **Config/no-key** — `Settings2 + "No API key configured" + monospace path`
5. **Empty (key valid)** — `Activity + "No monitors found"` + body copy
6. **Populated** — DIGEST section (clean-state line or `<ul>` of DigestEntryRow) + Separator + MONITORS section (ScrollArea + MonitorRow list)

Monitor rows include: 8px status dot, truncating name, color-mix Badge (hidden for unknown), `opacity: 0.55` for paused rows, `aria-label` per UI-SPEC.

Digest entries: `"{name} — down {duration}, recovered {time}"` (recovered) and `"{name} — still down ({elapsed})"` (ongoing, rendered in `var(--status-down)`).

Also fixed `UptimeDigestEntry` in `api.ts` to match the server's `DigestEntry` shape (Rule 1 bug — old interface had `monitorId/startedAt/duration`, server sends `monitorName/type/durationSeconds/recoveredAt/elapsedSeconds`).

### Task 3 — Wire into DashboardGrid

Modified `DashboardGrid.tsx` to render `<UptimePanel />` for `panel.id === 'uptime'` inside the unchanged `PanelMotionWrapper`. All other panels keep the generic `PanelShell + skeleton` path.

Updated `DashboardGrid.test.tsx` to wrap renders in `QueryClientProvider` (Rule 1 fix — `UptimePanel` now calls `useQuery`, which requires the context the existing test didn't provide).

---

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] UptimeDigestEntry client type mismatch**
- **Found during:** Task 2 implementation
- **Issue:** `api.ts` defined `UptimeDigestEntry` with `monitorId`, `url`, `startedAt`, `duration` — the old planning-phase shape. The server's `DigestEntry` uses `monitorName`, `type:'recovered'|'ongoing'`, `durationSeconds?`, `recoveredAt?`, `elapsedSeconds?`, `sortKey`.
- **Fix:** Replaced the client interface in `api.ts` to mirror the actual server type exactly.
- **Files modified:** `client/src/lib/api.ts`
- **Commit:** 114776c

**2. [Rule 1 - Bug] Duplicate React instance from @radix-ui packages in client/node_modules**
- **Found during:** Task 2 GREEN phase (tests failing with "Invalid hook call")**
- **Issue:** `ScrollArea` and `Separator` from `@radix-ui` were only in `client/node_modules`, loading their own React copy. The existing vitest `dedupe` list only covered `lucide-react`, `framer-motion`, etc.
- **Fix:** Added `@radix-ui/react-scroll-area`, `@radix-ui/react-separator`, `@radix-ui/react-tooltip` to the `dedupe` list in `vitest.config.ts` and installed them as root devDeps.
- **Files modified:** `vitest.config.ts`, `package.json`
- **Commit:** 114776c

**3. [Rule 3 - Blocking] @testing-library/user-event missing**
- **Found during:** Task 2 GREEN phase (import resolution failure)
- **Issue:** `@testing-library/user-event` was not installed; the test file's `userEvent` import failed.
- **Fix:** Verified package is legitimate (npmjs.com: `@testing-library/user-event@14.6.1`); installed as root devDep.
- **Commit:** 114776c

**4. [Rule 1 - Bug] DashboardGrid tests failed after Task 3 wiring**
- **Found during:** Task 3 full-suite run
- **Issue:** Wiring `<UptimePanel />` into the grid caused `DashboardGrid.test.tsx` to fail with "No QueryClient set" — `useUptime` calls `useQuery`, which requires a `QueryClientProvider` that the original test lacked.
- **Fix:** Wrapped renders in `renderWithQuery()` helper (creates a fresh `QueryClient` per test, retry: false, no refetchInterval).
- **Files modified:** `client/src/components/layout/DashboardGrid.test.tsx`
- **Commit:** b3a8c70

---

## TDD Gate Compliance

- RED gate: commit `661bdf5` — `test(02-05): add failing UptimePanel tests + extend PanelShell props (RED)` — 8 tests failed because `UptimePanel.tsx` did not exist.
- GREEN gate: commit `114776c` — `feat(02-05): implement UptimePanel two-section layout with all 6 states (GREEN)` — all 8 tests pass.

---

## Known Stubs

None. The UptimePanel consumes real data from `useUptime()` → `/api/uptime` → `UptimeProvider`. No hardcoded empty values flow to the UI.

---

## Threat Flags

No new threat surface found beyond what is already in the plan's `<threat_model>`:
- T-02-10: No API key field appears in the rendered DOM (UptimePanel never references any secret).
- T-02-11: All monitor names and digest strings are rendered as React text nodes (no `dangerouslySetInnerHTML`).
- T-02-SC: No new third-party packages added beyond development-only testing utilities.

---

## Self-Check: PASSED

Files confirmed present:
- client/src/components/panels/UptimePanel.tsx: FOUND
- client/src/components/panels/UptimePanel.test.tsx: FOUND
- client/src/components/panels/PanelShell.tsx (contains `onRefresh`): FOUND

Commits confirmed:
- 661bdf5 (RED): test(02-05): add failing UptimePanel tests + extend PanelShell props
- 114776c (GREEN): feat(02-05): implement UptimePanel two-section layout with all 6 states
- b3a8c70: feat(02-05): wire UptimePanel into DashboardGrid 'uptime' slot
