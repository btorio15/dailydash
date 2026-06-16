---
phase: 02-uptime-panel
plan: "04"
subsystem: client/data-fetching
tags: [tanstack-query, zustand, uptime, polling, bff-client]
dependency_graph:
  requires: ["02-03"]
  provides: ["02-05"]
  affects: ["client/src/lib/api.ts"]
tech_stack:
  added: []
  patterns:
    - "TanStack Query useQuery with refetchInterval for live panel polling"
    - "Zustand selector (useUIStore) in queryKey for session-scoped cache keying"
    - "fetchUptime helper factored out of hook queryFn for testability"
key_files:
  modified:
    - client/src/lib/api.ts
decisions:
  - "Client-side UptimePanelResponse/UptimeData types defined locally in api.ts — no cross-tree import from server/providers/types.ts"
  - "fetchUptime factored as exported helper (not inlined in queryFn) so Plan 05 tests can call it directly if needed"
metrics:
  duration: "~5 minutes"
  completed: "2026-06-16"
  tasks_completed: 1
  files_modified: 1
---

# Phase 2 Plan 04: useUptime TanStack Query Hook Summary

## One-liner

JWT-free TanStack Query hook polling `/api/uptime` every 60s with session-scoped cache keying via Zustand `lastOpenedAt`.

## What Was Built

Added `fetchUptime(lastOpenedAt)` and `useUptime()` to `client/src/lib/api.ts` as the client half of the BFF seam established in Plan 03.

**`fetchUptime(lastOpenedAt: string | null)`** — exported async fetcher that:
- Builds `/api/uptime?lastOpenedAt=<encoded>` when `lastOpenedAt` is truthy (omits param otherwise)
- Only calls the local BFF route — never `api.uptimerobot.com` (T-02-09 mitigated)
- Throws `Uptime fetch failed: <status>` on non-ok HTTP responses

**`useUptime()`** — TanStack Query hook that:
- Reads `lastOpenedAt` from Zustand via `useUIStore((s) => s.lastOpenedAt)`
- Uses `queryKey: ['uptime', lastOpenedAt]` — new session value re-keys cache (UP-03 / D-09)
- `refetchInterval: 60_000` / `staleTime: 55_000` — combined with backend `getOrFetch(60_000)` cache ensures poll volume stays well under UptimeRobot's 10 req/min rate limit (T-02-08 mitigated)
- Returns `refetch()` from useQuery — wired to the manual refresh button in Plan 05 (UX-03)

**Client-side types** — `UptimePanelResponse`, `UptimeData`, `UptimeMonitor`, `UptimeDigestEntry` defined in api.ts (mirroring server shapes) to avoid importing from `server/providers/types.ts` across the client/server boundary.

**`useDashboardLoad` untouched** — no regression to Phase 1 hooks.

## Tasks

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | Add fetchUptime + useUptime hook to api.ts | efc1f5c | client/src/lib/api.ts |

## Verification

- `npm test`: 64/64 tests pass (no regressions)
- `npm run build`: TypeScript type-check + Vite build clean
- `useUptime` calls `/api/uptime` only (never `api.uptimerobot.com`)
- `queryKey` includes `lastOpenedAt` from Zustand store
- `refetchInterval: 60_000` and `staleTime: 55_000` present in hook config
- `fetchUptime` and `useUptime` exported from `client/src/lib/api.ts`

## Deviations from Plan

None — plan executed exactly as written.

Client-side type definitions (`UptimePanelResponse`, `UptimeData`, etc.) were added locally in `api.ts` rather than importing from the server directory — this is the correct approach for a monorepo with separate client/server TypeScript configs and was implied by the plan's "do not transform the envelope here" directive.

## Known Stubs

None. This plan only adds a data-fetching hook — no UI rendering.

## Threat Flags

None. The hook calls only the local BFF `/api/uptime` route; no direct external API calls from the browser. T-02-08 and T-02-09 mitigations confirmed present in implementation.

## Self-Check: PASSED

- `client/src/lib/api.ts` exists and contains `fetchUptime` and `useUptime` exports
- Commit `efc1f5c` exists in git log
- 64 tests pass, build clean
