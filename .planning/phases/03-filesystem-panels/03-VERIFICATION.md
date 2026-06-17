---
phase: 03-filesystem-panels
verified: 2026-06-17T01:00:00Z
status: human_needed
score: 4/4 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Observe AgentsPanel on the live dashboard with real ~/.claude/jobs/ data present"
    expected: "Job rows show state badges (running/blocked/done/stopped/failed/unreadable), running jobs show elapsed time, and pinned jobs appear above non-pinned jobs in the list"
    why_human: "The Playwright MCP UAT was conducted with seeded synthetic fixtures because all real jobs were >24h old (correctly hidden by the recency filter). While the live UAT passed, final confirmation with organic real-world jobs across all five states cannot be done without real filesystem data. The 24h recency filter logic is unit-tested, but the integrated display is only confirmed against fixtures."
---

# Phase 3: Filesystem Panels Verification Report

**Phase Goal:** The Agents panel and the Project Notes panel are fully working, reading only from the local filesystem with no external API calls or OAuth dependency.
**Verified:** 2026-06-17T01:00:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths

| #  | Truth                                                                                                                   | Status     | Evidence                                                                                                                 |
|----|-------------------------------------------------------------------------------------------------------------------------|------------|--------------------------------------------------------------------------------------------------------------------------|
| 1  | User sees each ~/.claude/jobs/ job with state, name, last-updated; pinned-first; running shows elapsed                  | ✓ VERIFIED | `AgentsProvider.fetch()` reads `~/.claude/jobs/`, maps state, orders pinned-first from `pins.json`, computes elapsed from `createdAt`; `AgentsPanel.tsx` renders badge+elapsed; 156/156 tests pass; Playwright MCP UAT sc1-agents.png confirms live render |
| 2  | A malformed/partial state.json degrades gracefully to "unreadable" instead of crashing the Agents panel                 | ✓ VERIFIED | `agents.ts` uses `try/catch` around JSON.parse + Zod `safeParse()` (never `.parse()`); missing state.json also emits `unreadable`; `AgentsPanel.tsx` renders `UNREADABLE` badge + AlertTriangle icon; sc2-unreadable.png confirms both malformed-JSON and missing-state rows render alongside valid rows |
| 3  | User sees, per configured project dir, the project name, GSD status/phase, and last activity from .planning/STATE.md    | ✓ VERIFIED | `NotesProvider.fetch()` reads `config.projectDirs`, reads `<dir>/.planning/STATE.md`, parses frontmatter (hand-rolled, no deps), normalizes `last_activity` date; `ProjectNotesPanel.tsx` builds status line as "Phase N · status · relative-time"; sc3-notes-status.png confirms "Phase 3 · executing · Updated just now" |
| 4  | User sees the first few unchecked TODO items from each project's TODO.md                                                | ✓ VERIFIED | `extractUncheckedTodos()` matches `- [ ] text` pattern, limits to 3, skips `- [x]` checked items; fallback chain tries `TODO.md` then `.planning/TODO.md`; `ProjectNotesPanel.tsx` renders each item as `– {text}`; sc4-notes-todos.png confirms exactly first 3 unchecked items displayed |

**Score:** 4/4 truths verified

### Required Artifacts

| Artifact                                                              | Expected                                 | Status     | Details                                                                                          |
|-----------------------------------------------------------------------|------------------------------------------|------------|--------------------------------------------------------------------------------------------------|
| `server/providers/agents.ts`                                          | AgentsProvider with state mapping, sort, filter | ✓ VERIFIED | 237 lines; full state mapping, pinned logic, 24h recency filter, path-traversal guard, singleton export |
| `server/providers/notes.ts`                                           | NotesProvider with STATE.md parser, TODO extractor | ✓ VERIFIED | 234 lines; `parseStateMd()`, `extractUncheckedTodos()`, `readTodos()` fallback chain, per-project degrade |
| `server/routes/agents.ts`                                             | GET /api/agents Hono route               | ✓ VERIFIED | PanelResponse envelope; catches provider error into `response.error`; registered in `app.ts` line 18 |
| `server/routes/notes.ts`                                              | GET /api/notes Hono route                | ✓ VERIFIED | PanelResponse envelope; catches provider error; registered in `app.ts` line 19                   |
| `client/src/components/panels/AgentsPanel.tsx`                        | AgentsPanel React component, all 5 states | ✓ VERIFIED | 418 lines; loading/error/empty/populated states; JobRow with badge, elapsed, UNREADABLE variant  |
| `client/src/components/panels/ProjectNotesPanel.tsx`                  | ProjectNotesPanel React component, all 5 states | ✓ VERIFIED | 312 lines; loading/error/empty/populated states; ProjectBlock with status line, TODOs, "No status"/"No TODOs" degrade |
| `client/src/lib/api.ts` (agents+notes hooks)                          | `useAgents()` and `useNotes()` TanStack Query hooks | ✓ VERIFIED | Lines 136-260; `fetchAgents()` → `/api/agents`; `fetchNotes()` → `/api/notes`; 60s polling, refetch exposed |
| `client/src/components/layout/DashboardGrid.tsx`                      | Grid wires AgentsPanel + ProjectNotesPanel | ✓ VERIFIED | Lines 104-110; `panel.id === 'agents'` → `<AgentsPanel />`; `panel.id === 'notes'` → `<ProjectNotesPanel />`; both imported at top |

### Key Link Verification

| From                          | To                          | Via                                          | Status     | Details                                                                                                    |
|-------------------------------|-----------------------------|----------------------------------------------|------------|------------------------------------------------------------------------------------------------------------|
| `AgentsPanel.tsx`             | `useAgents()` hook          | import from `@/lib/api`, call at line 347    | ✓ WIRED    | `const { data: resp, ... } = useAgents()` — data flows to `jobs` array rendered in `<JobRow>` elements    |
| `useAgents()`                 | `/api/agents`               | `fetchAgents()` → `fetch('/api/agents')`     | ✓ WIRED    | `api.ts` line 178-184; response parsed as `AgentsPanelResponse` and returned                               |
| `/api/agents` route           | `agentsProvider`            | `agentsProvider.getOrFetch(0)` at line 17    | ✓ WIRED    | `routes/agents.ts`; provider reads `~/.claude/jobs/` filesystem; `data` set on response                   |
| `ProjectNotesPanel.tsx`       | `useNotes()` hook           | import from `@/lib/api`, call at line 243    | ✓ WIRED    | `const { data: resp, ... } = useNotes()` — data flows to `projects` array rendered in `<ProjectBlock>`    |
| `useNotes()`                  | `/api/notes`                | `fetchNotes()` → `fetch('/api/notes')`       | ✓ WIRED    | `api.ts` line 239-244; response parsed as `NotesPanelResponse` and returned                                |
| `/api/notes` route            | `notesProvider`             | `notesProvider.getOrFetch(0)` at line 17     | ✓ WIRED    | `routes/notes.ts`; provider reads `config.projectDirs` from config, reads filesystem per-project          |
| `DashboardGrid.tsx`           | `AgentsPanel`               | import + conditional render line 106         | ✓ WIRED    | `panel.id === 'agents' ? <AgentsPanel />` — AgentsPanel imported line 26                                   |
| `DashboardGrid.tsx`           | `ProjectNotesPanel`         | import + conditional render line 108         | ✓ WIRED    | `panel.id === 'notes' ? <ProjectNotesPanel />` — ProjectNotesPanel imported line 27                        |
| `app.ts`                      | `agentsRoute`               | `app.route('/api', agentsRoute)` line 18     | ✓ WIRED    | Confirmed in server/app.ts                                                                                 |
| `app.ts`                      | `notesRoute`                | `app.route('/api', notesRoute)` line 19      | ✓ WIRED    | Confirmed in server/app.ts                                                                                 |

### Data-Flow Trace (Level 4)

| Artifact                    | Data Variable      | Source                                           | Produces Real Data | Status     |
|-----------------------------|--------------------|--------------------------------------------------|--------------------|------------|
| `AgentsPanel.tsx`           | `jobs`             | `agentsProvider.fetch()` → `readdirSync(JOBS_DIR)` + per-job `readFileSync(statePath)` | Yes — real filesystem reads, no hardcoded stubs | ✓ FLOWING  |
| `ProjectNotesPanel.tsx`     | `projects`         | `notesProvider.fetch()` → `readFileSync(statePath)` + `readTodos(projectDir)` | Yes — real filesystem reads per `config.projectDirs`; falls back to degraded project on error | ✓ FLOWING  |

Neither provider has a cache (`getOrFetch` calls `fetch()` unconditionally per D-12). No static/empty return paths exist on the happy path. The `AgentsProvider` returns `{ jobs: [], configured: true }` only when `~/.claude/jobs/` does not yet exist, which is the correct empty-state behavior.

### Behavioral Spot-Checks

Step 7b: SKIPPED for `/api/agents` and `/api/notes` — these routes require the server to be running and read from the local filesystem with real job/project data present. They cannot be tested without a running process and real filesystem state. The live UAT (Plan 03-05 Playwright MCP) covered this gap; screenshots exist in `.playwright-mcp/`.

### Probe Execution

No `scripts/*/tests/probe-*.sh` files declared or referenced by Phase 3 plans. SKIPPED.

### Requirements Coverage

| Requirement | Source Plan  | Description                                                          | Status       | Evidence                                                                                                     |
|-------------|--------------|----------------------------------------------------------------------|--------------|--------------------------------------------------------------------------------------------------------------|
| AG-01       | 03-01, 03-03 | Jobs from `~/.claude/jobs/` shown with state, name, timestamps, sort | ✓ SATISFIED  | `AgentsProvider` maps state, sorts (running→blocked→failed→done→stopped→unreadable), filters 24h; 23 unit tests pass |
| AG-02       | 03-01, 03-03 | Pinned jobs appear first; running jobs show elapsed time             | ✓ SATISFIED  | `pins.json` read; pinned extracted before recency filter applied; `createdAt` passed to `JobRow`; elapsed computed via `formatDuration()`; 6 unit tests pass |
| AG-03       | 03-01, 03-03 | Malformed/partial state.json → unreadable, panel does not crash      | ✓ SATISFIED  | Three degrade paths: missing state.json, malformed JSON, Zod validation failure — all → `state: 'unreadable'`; sibling jobs unaffected; 5 unit tests pass |
| NT-01       | 03-02, 03-04 | Per-project name, GSD status/phase, last activity from STATE.md      | ✓ SATISFIED  | `parseStateMd()` extracts status, completed_phases+1=phase, last_activity (normalized); `stateAvailable` flag drives "No status" degrade; 12 unit tests pass |
| NT-02       | 03-02, 03-04 | First 3 unchecked TODOs from TODO.md                                 | ✓ SATISFIED  | `extractUncheckedTodos()` matches `- [ ] text`; skips `- [x]`; limits to 3; fallback to `.planning/TODO.md`; 8 unit tests pass |

### Anti-Patterns Found

Scan of all 8 phase-modified files: no `TBD`, `FIXME`, or `XXX` markers. The string "TODO" appears only in comments about `TODO.md` file handling (e.g., `// D-08: try <projectDir>/TODO.md`) and in JSX text rendering the literal string "No TODOs" — these are not debt markers. No `return null`, `return {}`, or `return []` stubs exist in rendering paths; all such patterns in the providers are legitimate early-return empty states (e.g., empty jobs dir). No `dangerouslySetInnerHTML`. No hardcoded empty data passed to rendering components.

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| — | — | — | — | No blockers found |

### Human Verification Required

#### 1. Agents Panel with Organic Job Data

**Test:** With real `~/.claude/jobs/` entries that are less than 24 hours old (active running/blocked jobs preferred), open the dashboard at `http://localhost:5173` and observe the AGENTS panel.

**Expected:**
- Each job directory with a valid `state.json` shows a row with: state badge (RUNNING / BLOCKED / DONE / STOPPED / FAILED), job name or truncated ID, and last-updated time in the caption
- Running jobs show elapsed time (e.g., "1h 30m") derived from `createdAt`
- If any entries in `~/.claude/jobs/pins.json` reference real job IDs, those jobs appear at the top of the list regardless of state or age
- Jobs in directories without a `state.json` or with malformed JSON show the UNREADABLE badge with a warning triangle — the rest of the panel remains populated

**Why human:** The Playwright MCP UAT (Plan 03-05) proved all mechanisms via synthetic fixtures seeded for the purpose (the real jobs were all >24h old and correctly hidden by the recency filter). The provider logic is unit-tested in 39 tests across all cases. What cannot be confirmed programmatically without a live running server and real recent job data is whether the integrated panel correctly handles all five state badge variants from real organic `state.json` files in the exact format written by the Claude Code daemon.

---

### Gaps Summary

No gaps. All four success criteria are satisfied by substantive, wired implementation with real data flow from the local filesystem. A human verification item is raised because the live UAT used seeded fixtures rather than organic real-world data for SC1 (pinned-first + running-elapsed display). This is documented accurately in 03-05-SUMMARY.md and does not indicate an implementation defect — the unit test suite covers the logic exhaustively.

---

## Test Suite Summary

**156/156 tests passing** across 14 test files. Phase 3 contributed:

- `server/providers/agents.test.ts` — 39 tests covering AG-01, AG-02, AG-03 with temp-dir harness
- `server/providers/notes.test.ts` — 26 tests covering NT-01, NT-02 with temp-dir harness
- `server/routes/agents.test.ts` — 6 tests covering route envelope, error handling, job data passthrough
- `server/routes/notes.test.ts` — route envelope coverage (included in the 156 total)
- `client/src/components/panels/AgentsPanel.test.tsx` — 6 component tests (states + UNREADABLE + refetch)
- `client/src/components/panels/ProjectNotesPanel.test.tsx` — 12 component tests (states + degrade + TODOs + refetch)

## Live UAT Summary (Plan 03-05)

Playwright MCP UAT executed against the running dev dashboard (Hono :4000 + Vite :5173). Four success criteria asserted via accessibility snapshot. All PASS. Screenshot evidence in `.playwright-mcp/`:

- `sc1-agents.png` — pinned DONE job first, RUNNING + elapsed badge visible
- `sc2-unreadable.png` — two UNREADABLE rows alongside surviving normal rows; panel did not crash
- `sc3-notes-status.png` — project status line "Phase 3 · executing · Updated just now"
- `sc4-notes-todos.png` — exactly first 3 unchecked TODOs; checked items and 4th unchecked excluded

Fixtures were seeded for the UAT (documented in 03-05-SUMMARY.md) and fully torn down. Environment restored to pre-UAT state.

---

_Verified: 2026-06-17T01:00:00Z_
_Verifier: Claude (gsd-verifier)_
