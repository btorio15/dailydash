---
phase: "06-today-s-destination-panel"
plan: "02"
subsystem: "frontend"
tags: ["destination", "panel", "hook", "tdd", "react", "tanstack-query"]
dependency_graph:
  requires:
    - "06-01 — GET /api/destination + GET /api/destination/image backend routes"
  provides:
    - "client/src/lib/api.ts — DestinationData, DestinationPanelResponse, fetchDestination, useDestination"
    - "client/src/components/panels/TodaysDestinationPanel.tsx — 6-state destination panel component"
    - "client/src/components/panels/TodaysDestinationPanel.test.tsx — jsdom component tests"
  affects:
    - "06-03 — grid placement plan (imports TodaysDestinationPanel for DashboardGrid)"
tech_stack:
  added: []
  patterns:
    - "useDestination() mirrors useNotes/useAgents: static queryKey ['destination'], refetchInterval 60_000, staleTime 0"
    - "HeroImageLayout: full-bleed postcard with padding-negating margin trick, top+bottom scrim divs (oklch constants), z-index 0/1/2 layers"
    - "TextOnlyLayout: column flex, standard card tokens, 4-line WebkitLineClamp, no img/scrims"
    - "EmptyBlock/ErrorBlock/LoadingSkeleton sub-components matching ProjectNotesPanel pattern"
    - "PanelShell never conditionally unmounted (CONTEXT D-09)"
    - "TDD RED/GREEN cycle: test → implementation → full suite green"
key_files:
  created:
    - "client/src/components/panels/TodaysDestinationPanel.tsx"
    - "client/src/components/panels/TodaysDestinationPanel.test.tsx"
  modified:
    - "client/src/lib/api.ts"
decisions:
  - "Hero layout uses negative margin trick (calc(-1 * var(--space-2))) to negate CardContent padding without modifying PanelShell — image bleeds edge-to-edge clipped by CardContent overflow:hidden"
  - "Scrim values (oklch(0 0 0 / 0.55) top, oklch(0.08 0.01 264 / 0.92) bottom) are intentional image-layer constants, not theme tokens — unchanged in light mode per 06-UI-SPEC § Color"
  - "City text uses #ffffff (white) per 06-UI-SPEC Color table — the one documented hex exception; hook overlay uses oklch(0.95 0 0 / 0.9)"
  - "Country span is a child of the city span element: <span>City<span>, Country</span></span> — matches typography contract"
  - "Hero mode: 3-line WebkitLineClamp for hook; text-only mode: 4-line clamp (more room without scrim)"
metrics:
  duration_minutes: 10
  completed_date: "2026-06-20"
  tasks_completed: 2
  files_changed: 3
---

# Phase 06 Plan 02: TodaysDestinationPanel Frontend Summary

TanStack Query hook (`useDestination`) and 6-state React component (`TodaysDestinationPanel`) for the full-bleed postcard destination panel — hero image fills the tile with scrim overlays, degrades cleanly to text-only when no image, and surfaces empty/error states without breaking sibling panels.

## What Was Built

### client/src/lib/api.ts (modified)

Appended a "Destination panel" section mirroring the `useNotes` / `useAgents` pattern:

- `DestinationData` interface: `{ city, country, hook, imageAvailable, slug }` — client-side mirror of `server/providers/destination.ts` (not imported across the boundary)
- `DestinationPanelResponse` interface: `{ data: DestinationData | null, lastFetchedAt: string | null, error: string | null }`
- `fetchDestination()`: `fetch('/api/destination')`, throws on non-ok response with status code in message
- `useDestination()`: static `queryKey: ['destination']`, `refetchInterval: 60_000`, `staleTime: 0`

### client/src/components/panels/TodaysDestinationPanel.tsx (new)

All 6 states implemented as sub-components:

- `LoadingSkeleton`: single `<div className="shimmer">` filling 100% height
- `ErrorBlock`: centered flex, AlertCircle 16px `var(--status-down)`, "Could not load destination" heading, sub-copy, `<Button variant="outline" size="sm">Retry Connection</Button>`
- `EmptyBlock`: centered flex, MapPin 30px `var(--muted-foreground)` opacity 0.55, "Today's pick is brewing" heading (font-weight 700), sub-copy max-width 200px
- `HeroImageLayout`: padding-negating relative container, `<img src="/api/destination/image" loading="lazy" decoding="async" alt="{City}, {Country} — today's travel destination">`, top scrim (height 90px, oklch(0 0 0 / 0.55) gradient), bottom scrim (height 62%, oklch(0.08 0.01 264 / 0.92) gradient), z-index 2 overlay with city/country span + 3-line-clamp hook
- `TextOnlyLayout`: column flex with `var(--space-4)` padding, city in `var(--card-foreground)`, country/hook in `var(--muted-foreground)`, 4-line hook clamp

Main `TodaysDestinationPanel` component:
- `const { data: resp, isLoading, isFetching, isError, refetch } = useDestination()`
- State 2 (refresh): `contentOpacity = isFetching && hasData ? 0.6 : 1` with `transition: opacity 150ms ease-out`
- PanelShell props: `name="TODAY'S DESTINATION"`, `Icon={MapPin}`, `refreshLabel="Refresh destination"`, `statusDot="unknown"`

### client/src/components/panels/TodaysDestinationPanel.test.tsx (new)

5 test cases covering all required states:
- State 4 (empty): `data: null, error: null` → "Today's pick is brewing" text
- State 3 (error via `isError`): error heading + "Retry Connection" button
- State 3 (error via `resp.error`): envelope error field triggers same error block
- State 6 (text-only): `imageAvailable: false` → city + hook text, `container.querySelector('img') === null`
- State 5 (hero): `imageAvailable: true` → `<img>` with `src="/api/destination/image"` and alt containing city/country
- State 1 (loading): `isLoading: true` → `.shimmer` element present, PanelShell header still rendered

## TDD Gate Compliance

| Gate | Commit | Status |
|------|--------|--------|
| RED (test) | ad536bf | 5 tests failing — correct (TodaysDestinationPanel.tsx did not exist) |
| GREEN (feat) | 27a3c54 | 6 tests passing (6 cases in file) |

## Verification Results

| Command | Result |
|---------|--------|
| `npx vitest run client/src/components/panels/TodaysDestinationPanel.test.tsx` | 6/6 passed |
| `npx vitest run` (full suite) | 342/342 passed (34 test files) |
| `npx tsc -p client/tsconfig.json --noEmit` | No errors |
| `git diff package.json client/package.json` | Empty — zero new deps |

## Commits

| Hash | Type | Description |
|------|------|-------------|
| 765bdfe | feat | Task 1 — add DestinationData types, fetchDestination, useDestination hook to api.ts |
| ad536bf | test | Task 2 RED — add failing tests for TodaysDestinationPanel 6 states |
| 27a3c54 | feat | Task 2 GREEN — TodaysDestinationPanel 6-state destination panel |

## Deviations from Plan

None — plan executed exactly as written.

The `WebkitLineClamp` / `WebkitBoxOrient` properties are written in camelCase in the inline style object as TypeScript requires; the visual result matches the 06-UI-SPEC CSS values exactly.

## Threat Surface Scan

All threats from the plan's threat model addressed:
- T-06-05 (XSS): vault-sourced strings (`city`, `country`, `hook`) rendered exclusively as React text children — never `dangerouslySetInnerHTML`. React auto-escapes.
- T-06-06 (broken UI): PanelShell never conditionally unmounts; null/error responses render contained sub-components without affecting siblings.
- T-06-SC (npm installs): `@testing-library/react` (16.3.2) confirmed already present in root `devDependencies` from Phase 4 — no new packages added.

No new threat surfaces discovered beyond the plan's threat register.

## Known Stubs

None. The panel renders real data from the Plan 01 backend — the component needs to be placed on the grid (Plan 03) to be user-visible, but all data paths are fully wired.

## Self-Check

### Files exist:
- client/src/lib/api.ts: FOUND (modified — DestinationData, fetchDestination, useDestination exported)
- client/src/components/panels/TodaysDestinationPanel.tsx: FOUND
- client/src/components/panels/TodaysDestinationPanel.test.tsx: FOUND

### Commits exist:
- 765bdfe: FOUND (feat(06-02): add DestinationData types...)
- ad536bf: FOUND (test(06-02): add failing tests...)
- 27a3c54: FOUND (feat(06-02): TodaysDestinationPanel...)

## Self-Check: PASSED
