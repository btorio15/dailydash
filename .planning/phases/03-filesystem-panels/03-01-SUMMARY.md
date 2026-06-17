---
phase: 03-filesystem-panels
plan: 01
subsystem: api
tags: [filesystem, zod, hono, node-fs, agents, provider]

# Dependency graph
requires:
  - phase: 02-uptime-panel
    provides: PanelProvider<TData> contract, singleton export pattern, uptime.ts class skeleton, uptime.test.ts harness (mkdtempSync + env override)
  - phase: 01-foundation-design-system
    provides: types.ts PanelProvider/PanelResponse interfaces, vitest config with environmentMatchGlobs
provides:
  - server/providers/agents.ts — AgentsProvider implementing PanelProvider<AgentsData>, per-item degrade loop, Zod JobStateSchema, DAILYDASH_JOBS_DIR env override
  - Exported types: AgentJob, AgentsData, DisplayState — consumed by Plan 03-02 route + 03-03 hook/panel
  - server/providers/agents.test.ts — 29 unit tests covering AG-01/AG-02/AG-03 with temp-dir harness
affects:
  - 03-02 (agents route imports agentsProvider, AgentsData)
  - 03-03 (client hook uses AgentJob, AgentsData types)
  - 03-04 (UAT validates live behavior of agentsProvider via /api/agents)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "DAILYDASH_JOBS_DIR env override pattern for provider test isolation (mirrors DAILYDASH_CONFIG_DIR)"
    - "Per-item degrade loop: existsSync + JSON.parse try/catch + Zod.safeParse inside per-job for loop; push unreadable and continue on any failure"
    - "Pitfall 8 fix: extract pinned jobs BEFORE applying 24h recency filter (pinned always shown)"
    - "Pitfall 7 fix: readdirSync with withFileTypes + isDirectory() filter excludes pins.json"
    - "Path traversal guard: resolve() + startsWith(JOBS_DIR + sep) as defense-in-depth"

key-files:
  created:
    - server/providers/agents.ts
    - server/providers/agents.test.ts
  modified: []

key-decisions:
  - "DAILYDASH_JOBS_DIR env var (not constructor injection) for test isolation — consistent with DAILYDASH_CONFIG_DIR pattern"
  - "Lazy JOBS_DIR resolution inside fetch() — reads env var on each call so test overrides are honored"
  - "Pinned extraction before recency filter — Pitfall 8 prevention: pinned done-3d-old jobs appear regardless of age"
  - "name: z.string().nullable().optional() in JobStateSchema to tolerate Python None → JSON null"
  - "getOrFetch() calls fetch() unconditionally — D-12: no cache for filesystem, no rate limit"
  - "sep from node:path used in startsWith guard to avoid path prefix false matches"

patterns-established:
  - "Pattern: Filesystem provider test harness — mkdtempSync + DAILYDASH_*_DIR env override + vi.resetModules() + dynamic import after env set"
  - "Pattern: Per-item degrade loop — never throw inside batch scan; push unreadable and continue"

requirements-completed: [AG-01, AG-02, AG-03]

# Metrics
duration: 25min
completed: 2026-06-17
---

# Phase 3 Plan 01: AgentsProvider Summary

**Filesystem provider that scans `~/.claude/jobs/` with Zod schema validation and per-item degrade loop — malformed/missing state.json yields `unreadable` record without crashing; pinned jobs bypass the 24h recency filter**

## Performance

- **Duration:** 25 min
- **Started:** 2026-06-17T23:30:00Z
- **Completed:** 2026-06-17T23:55:00Z
- **Tasks:** 2 (TDD: RED + GREEN)
- **Files modified:** 2

## Accomplishments

- AgentsProvider implementing PanelProvider<AgentsData> with JOBS_DIR lazy resolution and DAILYDASH_JOBS_DIR test override
- Per-item degrade loop: existsSync guard → JSON.parse try/catch → Zod.safeParse; any failure pushes `unreadable` record and continues (AG-03)
- Correct ordering: pinned extracted first (bypassing 24h filter), then non-pinned sorted by group rank (running→blocked→failed→done→stopped) with updatedAt descending within group (AG-01, AG-02)
- 29 unit tests covering all AG-01/AG-02/AG-03 requirements plus edge cases (null name, missing/malformed pins.json, Pitfall 7/8)

## Task Commits

Each task was committed atomically:

1. **Task 1: Wave 0 — AgentsProvider unit tests (RED)** - `370f3bf` (test)
2. **Task 2: AgentsProvider implementation (GREEN)** - `459bc3c` (feat)

**Plan metadata:** (docs commit below)

_TDD tasks: test commit (RED) then implementation commit (GREEN)_

## Files Created/Modified

- `server/providers/agents.ts` — AgentsProvider class, JobStateSchema, mapState, singleton export; exports AgentJob/AgentsData/DisplayState for downstream consumption
- `server/providers/agents.test.ts` — 29 unit tests with mkdtempSync harness, DAILYDASH_JOBS_DIR override, dynamic imports; covers all AG-01/AG-02/AG-03 behaviors

## Decisions Made

- Used `process.env.DAILYDASH_JOBS_DIR` env var (not constructor parameter) for test isolation — consistent with existing DAILYDASH_CONFIG_DIR pattern in loader.ts
- Read JOBS_DIR lazily inside `fetch()` (not at module load time) so test env overrides apply on each call — critical for vi.resetModules() harness
- `name: z.string().nullable().optional()` in JobStateSchema to handle Python `None` → JSON `null` (Pitfall 2)
- Used `sep` from `node:path` in the path traversal guard (`startsWith(JOBS_DIR + sep)`) to prevent false prefix matches on adjacent directories
- Pinned jobs extracted BEFORE applying 24h recency filter (Pitfall 8 prevention)
- `getOrFetch()` calls `fetch()` unconditionally — D-12 decision: filesystem reads are cheap, no rate limit, no cache needed

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None — the Zod schema required `z.string().nullable().optional()` for the `name` and `intent` fields (not just `z.string().optional()`) since Python `None` serializes to JSON `null` and Zod's `z.string()` rejects null values. This was documented in Pitfall 2 of the research and addressed directly in implementation.

## User Setup Required

None - no external service configuration required. AgentsProvider reads from `~/.claude/jobs/` which is populated by Claude Code automatically.

## Next Phase Readiness

- `AgentsProvider` singleton exported and ready for Plan 03-02 (`server/routes/agents.ts`)
- `AgentJob`, `AgentsData`, `DisplayState` types exported for Plan 03-03 (client hook + panel)
- All 29 unit tests green; full suite at 102/102 passing
- No blockers for next plan

## Known Stubs

None — AgentsProvider reads live data from `~/.claude/jobs/`; no mock data or placeholder values flow to consumers.

## Threat Flags

| Flag | File | Description |
|------|------|-------------|
| threat_flag: T-03-01 (mitigated) | server/providers/agents.ts | Path traversal via job directory name — mitigated by resolve() + startsWith(JOBS_DIR + sep) guard |
| threat_flag: T-03-02 (mitigated) | server/providers/agents.ts | DoS via malformed state.json — mitigated by per-item try/catch + .safeParse() |
| threat_flag: T-03-03 (mitigated) | server/providers/agents.ts | Info disclosure via extra keys in state.json — only AgentJob shape fields emitted to response |

---
*Phase: 03-filesystem-panels*
*Completed: 2026-06-17*
