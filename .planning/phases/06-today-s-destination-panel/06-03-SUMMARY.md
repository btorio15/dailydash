---
phase: 06-today-s-destination-panel
plan: "03"
subsystem: frontend/layout
tags: [panel-registry, dashboard-grid, layout-wiring, destination-panel]
dependency_graph:
  requires: ["06-01", "06-02"]
  provides: ["TRV-01", "TRV-03"]
  affects: ["client/src/components/panels/panel-registry.ts", "client/src/components/layout/DashboardGrid.tsx"]
tech_stack:
  added: []
  patterns: ["panel-registry additive entry", "COLUMNS flex-stack replacement", "PANEL_COMPONENTS additive key"]
key_files:
  created: []
  modified:
    - client/src/components/panels/panel-registry.ts
    - client/src/components/layout/DashboardGrid.tsx
decisions:
  - "Applied locked D-04 layout verbatim: Agents moved to col1, Destination as tall hero (flex 2 1 0) in col3 between Weather and QuickLinks"
  - "Resequenced all 8 stagger indices to column-by-column top-to-bottom order per UI-SPEC"
metrics:
  duration: "~5 minutes"
  completed: "2026-06-20T20:34:15Z"
  tasks_completed: 2
  tasks_total: 2
---

# Phase 6 Plan 03: Dashboard Layout Wiring Summary

**One-liner:** Registered destination panel in panel-registry.ts (MapPin, staggerIndex 6) and wired TodaysDestinationPanel into DashboardGrid per D-04 locked layout — Agents moved to col1, Destination as flex-2 tall hero in col3.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Register destination panel + resequence stagger | 829fff7 | client/src/components/panels/panel-registry.ts |
| 2 | Place panel in the grid + move Agents; verify build | 1717352 | client/src/components/layout/DashboardGrid.tsx |

## What Was Built

### Task 1 — panel-registry.ts

- Added `destination` entry: `{ id: 'destination', label: "TODAY'S DESTINATION", icon: 'MapPin', colSpan: 1, rowSpan: 2, staggerIndex: 6 }`
- Resequenced ALL 7 existing stagger indices to D-04 column-by-column order:
  - uptime: 0 (unchanged)
  - notes: 4 → 1
  - agents: 3 → 2
  - email: 1 → 3
  - calendar: 5 → 4
  - weather: 2 → 5
  - quicklinks: 6 → 7
- `PanelId` union type now includes `'destination'` (via TypeScript `as const` inference on the array)
- Updated JSDoc layout comment to describe D-04 three-column structure

### Task 2 — DashboardGrid.tsx

- Added import: `import { TodaysDestinationPanel } from '@/components/panels/TodaysDestinationPanel'`
- Added `destination: <TodaysDestinationPanel />` to `PANEL_COMPONENTS` record
- Replaced `COLUMNS` array with exact D-04 layout:
  - Col 1: `uptime (0 0 auto)` → `notes (1 1 0)` → `agents (1 1 0)` — Agents moved from col3
  - Col 2: `email (2 1 0)` → `calendar (1 1 0)` — unchanged
  - Col 3: `weather (1 1 0)` → `destination (2 1 0)` → `quicklinks (1 1 0)` — Destination as tall hero
- `STAGGER_INDEX` derived automatically from PANEL_REGISTRY (no direct edit needed — picks up new values)
- Updated JSDoc to reflect D-04 layout + stagger order

## Verification Results

- `grep -c "id: 'destination'"` → 1 (destination registered)
- `grep -c "staggerIndex"` → 8 (all 8 entries present with unique indices 0–7)
- `grep -q "TodaysDestinationPanel"` → found (import + PANEL_COMPONENTS key)
- `npm run build` → success (tsc + vite, 2309 modules, no type errors)
- `npm test` → 34 test files, 342 tests — all passed

## Deviations from Plan

None. Plan executed exactly as written. The `npm --prefix client run build` command in the plan's verify block doesn't match the project's build script structure (scripts are defined at root `package.json`, not in `client/package.json`). Used `npm run build` at root instead — functionally equivalent, runs `tsc -p server/tsconfig.json && vite build --config client/vite.config.ts`.

## Known Stubs

None. This is a pure wiring plan — no new component logic, data, or UI was introduced. TodaysDestinationPanel was built in Plan 06-02 and is fully wired.

## Threat Flags

None. This plan is pure layout config — no new network endpoints, auth paths, file access patterns, or schema changes at trust boundaries.

## Self-Check: PASSED

- [x] `client/src/components/panels/panel-registry.ts` — modified, 8 entries, destination registered
- [x] `client/src/components/layout/DashboardGrid.tsx` — modified, TodaysDestinationPanel imported + mounted
- [x] Commit 829fff7 exists: `feat(06-03): register destination panel + resequence stagger indices`
- [x] Commit 1717352 exists: `feat(06-03): wire TodaysDestinationPanel into dashboard grid (D-04)`
- [x] Build: clean (no type errors, no runtime errors)
- [x] Tests: 342/342 passing
