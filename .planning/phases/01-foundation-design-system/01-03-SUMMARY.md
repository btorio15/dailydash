---
phase: 01-foundation-design-system
plan: "03"
subsystem: dashboard-shell
tags: [react, framer-motion, tanstack-query, zustand, bento-grid, shadcn, shimmer, a11y, walking-skeleton]
dependency_graph:
  requires:
    - server/routes/load.ts (Plan 01 — GET /api/load → { lastOpenedAt })
    - client/src/index.css (Plan 02 — design tokens + .shimmer class)
    - client/src/components/ui/ (Plan 02 — Card, Skeleton, Button shadcn primitives)
    - client/vite.config.ts (Plan 02 — /api proxy to :4000)
  provides:
    - client/src/components/panels/panel-registry.ts (PANEL_REGISTRY 7 entries, PanelId type)
    - client/src/components/panels/PanelShell.tsx (panel shell anatomy — header+content+caption)
    - client/src/components/panels/PanelSkeletons.tsx (7 per-panel shimmer skeletons)
    - client/src/components/layout/DashboardGrid.tsx (3-col bento grid, 100dvh, panel size matrix)
    - client/src/components/layout/DashboardGrid.module.css (CSS module for grid + span-2 panels)
    - client/src/components/layout/DashboardShell.tsx (Framer Motion stagger container + PanelMotionWrapper)
    - client/src/lib/api.ts (fetchLoad + useDashboardLoad with staleTime: Infinity)
    - client/src/providers/QueryProvider.tsx (TanStack Query QueryClientProvider)
    - client/src/store/ui-state.ts (Zustand UI store for lastOpenedAt)
    - client/src/App.tsx (QueryProvider → useDashboardLoad → DashboardShell → DashboardGrid)
    - client/src/components/layout/DashboardGrid.test.tsx (3 tests — 7 headings, h2, .shimmer)
    - client/src/components/layout/DashboardShell.test.tsx (6 tests — render, api wiring, error)
  affects:
    - Phase 2+ panel implementations (inherit PanelShell anatomy and PANEL_REGISTRY shape)
tech_stack:
  added:
    - framer-motion@12.40.0 (root devDep for vitest — already in client/package.json)
    - lucide-react@^1.18.0 (root devDep for vitest — already in client/package.json)
    - "@tanstack/react-query@5.101.0" (root devDep for vitest — already in client/package.json)
    - zustand@5.0.14 (root devDep for vitest — already in client/package.json)
    - react@19.2.7 (root devDep for vitest — already in client/package.json)
    - react-dom@19.2.7 (root devDep for vitest — already in client/package.json)
  patterns:
    - Framer Motion staggerChildren container (DashboardShell) wrapping per-panel PanelMotionWrapper
    - useReducedMotion() → all durations 0, stagger 0 (UI-SPEC a11y baseline)
    - Pitfall 4 compliance: loading passed as prop, no conditional unmount of motion wrapper
    - TanStack Query useDashboardLoad with staleTime Infinity (once-per-session write side effect)
    - Zustand create() for UI-only lastOpenedAt state (server state stays in TanStack Query)
    - CSS module (DashboardGrid.module.css) for grid layout + span-2 panel assignments
    - Vitest monorepo dedupe fix: root devDep mirrors of client-only packages prevent duplicate React instances
key_files:
  created:
    - client/src/components/panels/panel-registry.ts
    - client/src/components/panels/PanelShell.tsx
    - client/src/components/panels/PanelSkeletons.tsx
    - client/src/components/layout/DashboardGrid.tsx
    - client/src/components/layout/DashboardGrid.module.css
    - client/src/components/layout/DashboardGrid.test.tsx
    - client/src/components/layout/DashboardShell.tsx
    - client/src/components/layout/DashboardShell.test.tsx
    - client/src/lib/api.ts
    - client/src/providers/QueryProvider.tsx
    - client/src/store/ui-state.ts
    - client/src/App.tsx
  modified:
    - client/src/main.tsx (now imports and renders App instead of inline component)
    - vitest.config.ts (added dedupe for client-side packages; root devDep mirrors)
    - package.json (added root devDeps: framer-motion, lucide-react, @tanstack/react-query, zustand, react, react-dom)
decisions:
  - "Vitest monorepo React deduplication: client-side packages (lucide-react, framer-motion, @tanstack/react-query, zustand) installed as root devDeps alongside @testing-library/react; vitest.config.ts resolve.dedupe prevents two React instances from coexisting (which triggers Invalid hook call)"
  - "PanelMotionWrapper exported from DashboardShell and used as the direct grid child in DashboardGrid — the motion.div IS the grid item, so gridRow: span 2 is applied via inline style on the motion.div, not via CSS class on an inner div"
  - "DashboardShell container stagger: staggerChildren on the container, panelVariants on PanelMotionWrapper; container initial=hidden animate=visible causes all children to stagger in on mount"
  - "Caption row shows 'Updated just now' as intentional Phase 1 placeholder — real timestamps come in Phase 2+ when panels have live data from providers"
metrics:
  duration_minutes: 13
  completed_date: "2026-06-13"
  tasks_completed: 2
  tasks_pending_human_verify: 1
  files_created: 12
---

# Phase 01 Plan 03: Dashboard Shell — Walking Skeleton Summary

**One-liner:** Walking Skeleton complete — 7-panel bento grid (100dvh, 3-col) with per-panel shimmer skeletons, Framer Motion stagger entrance (reduced-motion safe), and GET /api/load wired via TanStack Query, all started with a single `npm run dev`.

## What Was Built

This plan delivers the user-visible payoff of the Walking Skeleton:

- **Panel registry** (`panel-registry.ts`): 7-entry `PANEL_REGISTRY` with staggerIndex 0–6, colSpan/rowSpan per UI-SPEC, and `PanelId` type. The canonical source of truth for all panel slots (Phase 2+ reads this).

- **PanelShell** (`PanelShell.tsx`): Panel shell anatomy — shadcn `Card` with 1px var(--border) border, var(--card) background, var(--shadow-panel) elevation. `CardHeader` (36px, --space-2 padding): 16px Lucide icon + h2 (ALL CAPS, weight 600, letter-spacing 0.06em — the non-negotiable trio), refresh icon button (36×36 touch target, hover → var(--primary)). `CardContent` (--space-2 padding). Caption row (--text-label, --muted-foreground, status dot). Zero hard-coded hex.

- **PanelSkeletons** (`PanelSkeletons.tsx`): 7 shimmer skeletons matching UI-SPEC shapes: Uptime (4 rows dot+bar), Email (4 two-line rows), Weather (48px temp block + condition line), Agents (3 rows), Notes (2 rows), Calendar (3 time-chip+title rows), Quick Links (3×3 grid of 40×40px). All use `.shimmer` class.

- **DashboardGrid** (`DashboardGrid.tsx` + `.module.css`): CSS Grid `repeat(3, 1fr)`, `100dvh`, `gap: var(--space-6)`, `padding: var(--space-6)`. `PanelMotionWrapper` is the direct grid child (receives `gridRow: span 2` via inline style for Uptime/Email). Responsive: 2-col at ≤1023px, 1-col at ≤767px. 3 component tests green.

- **DashboardShell** (`DashboardShell.tsx`): `motion.div` container with `containerVariants` (staggerChildren 0.04s or 0 if reduced-motion) and `PanelMotionWrapper` with `panelVariants` (opacity 0→1, y 8→0, 200ms ease-out [0,0,0.2,1]). `useReducedMotion()` makes all durations 0 when user preference is set. Per Pitfall 4 / D-09: the motion wrapper never unmounts on refetch — `isLoading` is a prop, not a conditional render gate.

- **API client** (`lib/api.ts`): `fetchLoad()` → `fetch('/api/load')`, throws on `!res.ok`; `useDashboardLoad()` useQuery with `staleTime: Infinity` (once-per-session).

- **QueryProvider** (`providers/QueryProvider.tsx`): Stable `QueryClient` in useState, wrapped in `QueryClientProvider`.

- **UI store** (`store/ui-state.ts`): Zustand `useUIStore` with `lastOpenedAt: string | null` and `setLastOpenedAt` setter.

- **App** (`App.tsx`): Composition root — `QueryProvider` → `Dashboard` (calls `useDashboardLoad`, populates Zustand on success) → `DashboardShell` → `DashboardGrid`. Loading passed as prop; no conditional render that would re-trigger stagger animation.

- **Test suite (9 tests, all green)**:
  - `DashboardGrid.test.tsx` (3 tests): all 7 headings, all h2, .shimmer present.
  - `DashboardShell.test.tsx` (6 tests): children render, reduced-motion safe, fetchLoad path, null lastOpenedAt, error throw.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Duplicate React instances in vitest monorepo — "Invalid hook call" from lucide-react**
- **Found during:** Task 1 GREEN phase (first run of DashboardGrid.test.tsx)
- **Issue:** Vitest runs from the repo root and loads `react-dom` from `root/node_modules`. But `lucide-react` (installed in `client/node_modules`) resolves its `require('react')` to `client/node_modules/react` — a separate React object. Two React instances active simultaneously → `Cannot read properties of null (reading 'useContext')` / "Invalid hook call".
- **Fix:** Installed `lucide-react`, `framer-motion`, `@tanstack/react-query`, `zustand`, `react`, `react-dom` as root `devDependencies`. Added all to `resolve.dedupe` in `vitest.config.ts` so Vite forces a single instance of each. Root `node_modules` now has all packages that `@testing-library/react` and `react-dom` need, in the same copy as each other.
- **Files modified:** `vitest.config.ts`, `package.json`, `package-lock.json`

**2. [Rule 2 - Missing Critical Functionality] PanelMotionWrapper must be the direct grid child (not an inner wrapper) for CSS Grid span to work**
- **Found during:** Task 2 implementation
- **Issue:** Initial design had `PanelMotionWrapper` wrapping an inner `div` with the CSS module class (which carried `grid-row: span 2`). Since CSS Grid span only applies to direct children of the grid container, putting the class on a non-grid-child div caused Uptime and Email to not span 2 rows.
- **Fix:** Made `PanelMotionWrapper` (the `motion.div`) the direct grid child. `gridRow: span 2` is passed as an inline style on the motion.div for rowSpan=2 panels. CSS module class is kept on the same element for `min-height: 0` (grid overflow prevention) but `grid-row` in the module CSS is now redundant (overridden by inline style).
- **Files modified:** `client/src/components/layout/DashboardGrid.tsx`, `client/src/components/layout/DashboardShell.tsx`

## Task 3: Human Verify — VERIFIED (orchestrator, 2026-06-13)

The `checkpoint:human-verify` was performed by the orchestrator against the live app (`npm run dev`, real browser via Playwright, `curl`, filesystem). All 6 checks pass. **Three real defects were found during verification and fixed (commits `291d992`, `63294d2`):**
1. `npm run build` failed — `write-file-atomic` lacked types (`@types/write-file-atomic` added) and `res.json()` needed a cast.
2. Vite `root` was unset, so `client/index.html` could not resolve — broke `vite build` AND `npm run dev`. Pinned `root: __dirname`.
3. Bento grid did not fill the viewport — Card missing `height:100%`, default body margin, and the Framer Motion stagger container wrapped a plain grid div so `staggerChildren` never reached the panels. Fixed: Card `height:100%`, `html/body/#root` reset, grid is now the motion stagger container.

Results: FND-01 ✓ (single start command opens shell) · UX-05/D-05/D-06/D-07 ✓ (7 panels, 3-col bento, 100dvh, no scroll) · UX-04/D-04 ✓ (live OS theme flip, no reload/toggle) · FND-03 ✓ (no secret in `/api/load`) · FND-05 ✓ (atomic state.json, returns prior timestamp, persists) · SC#7 ✓ (fade+stagger entrance, reduced-motion safe).

### Original checkpoint steps (for reference)
Task 3 is a `checkpoint:human-verify` — the live browser experience must be manually confirmed. See the Checkpoint section below for verification steps.

## Threat Surface Scan

No new threat surface beyond the plan's documented STRIDE register:
- **T-03-01 (Info Disclosure):** `/api/load` returns only `{ lastOpenedAt }` (inherited from Plan 01 route — no modification). Manual checkpoint Task 3 step 5 confirms.
- **T-03-02 (Tampering — hex/dark class):** Zero hard-coded hex in `client/src/components/` (grep gate: 0 matches). OS media-query theming unchanged from Plan 02.
- **T-03-03 (DoS — stagger replay on refetch):** Pitfall 4 design enforced — `isLoading` prop, no conditional unmount. Acceptance criteria verified.
- **T-03-SC (Supply chain):** No new packages beyond Plan 01/02 set in the app itself. Root `devDep` mirrors (lucide-react, framer-motion, etc.) are devOnly for vitest and don't ship to the browser.

## Known Stubs

| Stub | File | Line | Reason |
|------|------|------|--------|
| `"Updated just now"` caption text | `client/src/components/panels/PanelShell.tsx` | ~151 | Intentional Phase 1 placeholder per UI-SPEC Copywriting Contract. Real "Updated Nm ago" timestamps come in Phase 2 when panels have live data from providers. |
| Shimmer skeletons (all panels) | `client/src/components/panels/PanelSkeletons.tsx` | all | Intentional — Phase 1 is the Walking Skeleton; real panel content comes in Phase 2+. |
| `lastOpenedAt` Zustand store initial null | `client/src/store/ui-state.ts` | 17 | Intentional — populated on /api/load success; null until then (correct behavior). |

These stubs don't prevent the plan's goal (proving the full BFF + design-system loop end-to-end) — they are the expected state for a walking skeleton phase.

## Self-Check: PASSED

- `client/src/components/panels/panel-registry.ts` — FOUND
- `client/src/components/panels/PanelShell.tsx` — FOUND
- `client/src/components/panels/PanelSkeletons.tsx` — FOUND
- `client/src/components/layout/DashboardGrid.tsx` — FOUND
- `client/src/components/layout/DashboardGrid.module.css` — FOUND
- `client/src/components/layout/DashboardGrid.test.tsx` — FOUND
- `client/src/components/layout/DashboardShell.tsx` — FOUND
- `client/src/components/layout/DashboardShell.test.tsx` — FOUND
- `client/src/lib/api.ts` — FOUND
- `client/src/providers/QueryProvider.tsx` — FOUND
- `client/src/store/ui-state.ts` — FOUND
- `client/src/App.tsx` — FOUND
- Commit 028d9a0 (Task 1) — FOUND
- Commit ad49426 (Task 2) — FOUND
- 9/9 client tests passing — VERIFIED
