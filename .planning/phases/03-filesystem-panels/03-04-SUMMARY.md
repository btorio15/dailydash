---
phase: 03-filesystem-panels
plan: "04"
subsystem: notes-panel
tags: [hono, tanstack-query, react, notes, filesystem, panel, tdd]
dependency_graph:
  requires:
    - server/providers/notes.ts (notesProvider + NotesData/NoteProject from plan 03-02)
    - server/routes/agents.ts (agents route registration in app.ts — ADD ALONGSIDE, not replace)
    - client/src/components/panels/AgentsPanel.tsx (DashboardGrid agents branch — ADD ALONGSIDE)
    - client/src/lib/api.ts (useAgents/useUptime already present — ADD notes block alongside)
  provides:
    - server/routes/notes.ts (notesRoute GET /notes → notesProvider.getOrFetch(0))
    - client/src/lib/api.ts (NoteProject/NotesData/NotesPanelResponse types, fetchNotes, useNotes)
    - client/src/components/panels/ProjectNotesPanel.tsx (5-state component with ProjectBlock, buildStatusLine)
    - client/src/components/layout/DashboardGrid.tsx (notes slot wired to ProjectNotesPanel)
  affects:
    - 03-05 (UAT plan validates live ProjectNotesPanel + AgentsPanel together via Playwright)
tech_stack:
  added: []
  patterns:
    - "notes route mirrors agents route exactly: PanelResponse envelope, try/catch, getOrFetch(0), no lastOpenedAt"
    - "useNotes static queryKey ['notes'] — no dynamic param"
    - "buildStatusLine: milestone_name / Phase N · status · relative with sentinel guard ('milestone' → omit)"
    - "statusDot always 'unknown' — notes panel has no health semantics"
    - "ProjectBlock: name (600 weight) + status line + TODO ul[role='list'] with en-dash prefix"
    - "Separator between project blocks with index check (no trailing separator)"
    - "State-as-props: PanelShell never conditionally unmounted — skeleton/error/empty inside PanelShell children"
    - "T-03-10: project text rendered as React text children (auto-escaped), no dangerouslySetInnerHTML"
key_files:
  created:
    - server/routes/notes.ts
    - server/routes/notes.test.ts
    - client/src/components/panels/ProjectNotesPanel.tsx
    - client/src/components/panels/ProjectNotesPanel.test.tsx
  modified:
    - server/app.ts
    - client/src/lib/api.ts
    - client/src/components/layout/DashboardGrid.tsx
decisions:
  - "notes route uses getOrFetch(0) — D-12: no cache, filesystem reads are cheap"
  - "No lastOpenedAt query param — project notes have no 'since last opened' digest concept"
  - "useNotes queryKey is static ['notes'] — no dynamic dependency unlike useUptime"
  - "buildStatusLine uses formatLastUpdated on the already-normalized last_activity ISO string from provider"
  - "milestone_name sentinel guard in both server (notesProvider) and UI (buildStatusLine) for safety"
  - "statusDot='unknown' always passed to PanelShell — notes have no health/uptime semantics per UI-SPEC"
  - "Separator uses index check (index < projects.length - 1) to avoid trailing separator"
metrics:
  duration_minutes: 4
  completed_date: "2026-06-17"
  tasks: 3
  files_created: 4
  files_modified: 3
---

# Phase 03 Plan 04: ProjectNotesPanel Implementation Summary

**One-liner:** Notes route + useNotes 60s hook + ProjectNotesPanel with buildStatusLine, milestone prefix, per-project TODO en-dash list, all 5 states, and DashboardGrid 'notes' slot wired alongside the preserved agents/uptime branches.

## What Was Built

`server/routes/notes.ts` exposes `GET /api/notes` returning `PanelResponse<NotesData>` via `notesProvider.getOrFetch(0)` — mirrors the agents route exactly (no query params, D-12 no-cache, try/catch envelope).

`server/app.ts` registers `notesRoute` after `agentsRoute` — all 5 existing route registrations preserved.

`client/src/lib/api.ts` gains `NoteProject`, `NotesData`, `NotesPanelResponse` interfaces (exact server mirrors), `fetchNotes()`, and `useNotes()` with static `queryKey: ['notes']`, `refetchInterval: 60_000`, `staleTime: 55_000` — added alongside the agents/uptime blocks without modification.

`client/src/components/panels/ProjectNotesPanel.tsx` implements all five states inside a non-unmounting `PanelShell` (D-09/Pitfall 5): NotesSkeleton on load, ErrorBlock with "Could not load NOTES" on error, EmptyBlock with config path on empty, populated ScrollArea with `ProjectBlock` per project separated by `Separator` (no trailing). `buildStatusLine` produces `{milestone_name} / Phase N · {status} · {relative}` with sentinel guard (`'milestone'` → omit). `ProjectBlock` renders name (weight 600), status line (`'No status'` when `stateAvailable: false`), and TODO list (`– {text}` en-dash lines or `'No TODOs'` when `todosAvailable: false` or `todos.length === 0`). `statusDot="unknown"` always.

`client/src/components/layout/DashboardGrid.tsx` wires the `'notes'` slot to `<ProjectNotesPanel />` in the conditional chain after `'agents'` — uptime and agents branches unchanged.

## Tasks Completed

| # | Task | Phase | Commit | Result |
|---|------|-------|--------|--------|
| 1 RED | notes route test (failing) | TDD | 409e985 | 6 tests → 404 (no route yet) |
| 1 GREEN | notes route + app.ts registration | TDD | 4ba3fc9 | 6 tests pass |
| 2 | useNotes hook + client types in api.ts | direct | 103e49a | types + hook added |
| 3 RED | ProjectNotesPanel test (failing) | TDD | e204c48 | 12 tests → module-not-found |
| 3 GREEN | ProjectNotesPanel + DashboardGrid | TDD | 911e168 | 12 tests pass; 156 total |

## Key Functions

- `buildStatusLine(project)` — milestone prefix guard + `Phase N · status · relative` with `formatLastUpdated`
- `ProjectBlock({ project })` — name/status-line/TODO block; `role="listitem"`, `aria-label="{name} project"`
- `ErrorBlock({ onRetry })` — centered error with "Could not load NOTES" + "Retry Connection" button
- `EmptyBlock()` — "No projects configured" + "Add project paths to" + `<code>` config path
- `ProjectNotesPanel()` — main component consuming `useNotes()`, all 5 states, `statusDot="unknown"` always

## Deviations from Plan

None — plan executed exactly as written.

## TDD Gate Compliance

- Task 1 RED gate: commit `409e985` — `test(03-04)` prefix, 6 tests fail with 404 (route not found)
- Task 1 GREEN gate: commit `4ba3fc9` — `feat(03-04)` prefix, all 6 tests pass
- Task 3 RED gate: commit `e204c48` — `test(03-04)` prefix, 12 tests fail with module-not-found
- Task 3 GREEN gate: commit `911e168` — `feat(03-04)` prefix, all 12 tests pass, 156 total

## Threat Surface Scan

No new threat surface beyond the plan's threat model:

| Threat ID | Status | Evidence |
|-----------|--------|---------|
| T-03-10 (XSS) | Mitigated | Project name/status/TODO rendered as React text children; `dangerouslySetInnerHTML` absent from JSX |
| T-03-06 (DoS/malformed files) | Mitigated | Plan 02 provider handles per-project degrade; panel renders 'No status'/'No TODOs' |
| T-03-08 (info disclosure) | Mitigated | Route returns `err.message` only; same posture as uptime/agents routes |

## Known Stubs

None — `ProjectNotesPanel` reads live data from configured `projectDirs` via `useNotes()` → `/api/notes` → `notesProvider`. No mock data or placeholder values in the production code path.

## Self-Check: PASSED
