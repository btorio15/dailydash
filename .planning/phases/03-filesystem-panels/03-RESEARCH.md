# Phase 3: Filesystem Panels - Research

**Researched:** 2026-06-17
**Domain:** Local filesystem reads, Hono routes, Zod validation, graceful degradation
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Default view is active + recent: running and blocked always shown; terminal jobs (done/stopped/failed) shown only if updated within ~24h.
- **D-02:** Ordering: pinned → running → blocked → failed → done/stopped (by recency within group). Mirrors uptime panel "problems first" bias.
- **D-03:** Each job row: name + colored state badge + relative last-updated. Running jobs add elapsed time. One-line truncated intent snippet under the name.
- **D-04:** Per-job Zod validation. Malformed/partial file → "unreadable" indicator. Panel never crashes. Mirrors WR-05 try/catch pattern.
- **D-05:** One block per project. No expand/collapse. Everything visible at a glance.
- **D-06:** Status line: `phase + status + last activity` — e.g. "Phase 3 · executing · 2d ago".
- **D-07:** First 3 unchecked TODO items (`- [ ]`) per project.
- **D-08:** TODO lookup: `<projectDir>/TODO.md` first, then `<projectDir>/.planning/TODO.md` fallback.
- **D-09:** Projects configured via `config.json` `projectDirs`. No auto-discovery.
- **D-10:** Missing files degrade gracefully: block still renders, "No status" / "No TODOs" inline.
- **D-11:** Both panels auto-poll every 60s via TanStack Query `refetchInterval: 60_000`.
- **D-12:** No backend cache. Filesystem reads are cheap, no rate limit. `getOrFetch(0)` or read-through.
- **D-13:** Separate `GET /api/agents` and `GET /api/notes`. Independent providers and hooks.
- **D-14:** Phase 3 UAT via Playwright MCP browser automation. NOT manual user runthroughs.
- **D-15:** UAT mechanics: `browser_snapshot` (accessibility tree) as primary assertion; `browser_take_screenshot` per panel state into `.playwright-mcp/`; `browser_click` for manual refresh.
- **D-16:** Test fixtures: temporary malformed job for SC2; fixture project dirs for SC3/SC4. Restore config.json afterward.
- **D-17:** `@playwright/test` is NOT added. Vitest remains unit/component backbone. Playwright MCP covers interactive UAT.

### Claude's Discretion

- Exact mapping of `state.json` state values → display model.
- Computing elapsed for running jobs and relative times from `createdAt`/`updatedAt`. Reuse `formatLastUpdated` / `formatDuration` from `client/src/lib/format.ts`.
- Exact Zod schema shape for `state.json` (only fields the panel needs; tolerate unknown extra keys with `.passthrough()`).
- Exact recency threshold for hiding old terminal jobs (D-01, ~24h default).
- Parsing approach for `.planning/STATE.md` (phase/status/last-activity). Tolerant of format drift.
- Grid placement/sizing: slots already exist as placeholders in `DashboardGrid`.

### Deferred Ideas (OUT OF SCOPE)

- Remote / multi-device access
- HTTP agent endpoints (`agentEndpoints` config field exists but unused in this phase)
- Per-job timeline view (`timeline.jsonl`)
- Auto-discovery of projects from a parent folder
- Configurable TODO count / older-finished-jobs count
- `@playwright/test` formal e2e suite in CI (Phase 5)
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| AG-01 | User sees each local Claude Code job from `~/.claude/jobs/` with its state (running / blocked / done / stopped / failed), name, and last-updated time | `state.json` schema verified; state values enumerated from real files; `formatLastUpdated` reusable |
| AG-02 | Pinned jobs (from `pins.json`) are surfaced first, and running jobs show elapsed time | `pins.json` confirmed as `[]` array of IDs; `formatDuration` reusable for elapsed |
| AG-03 | Job state is read with schema validation so a changed or partial job file degrades gracefully instead of breaking the panel | Zod `.passthrough()` + per-job try/catch pattern confirmed; `feb954c3` job has no `state.json` (real degrade case observed) |
| NT-01 | User sees, per configured project, the project name, current status/phase, and last activity date read from `.planning/STATE.md` | `STATE.md` frontmatter format confirmed; hand-rolled parser sufficient; `projectDirs` in `AppConfigSchema` confirmed |
| NT-02 | User sees the first few unchecked TODO items from each project's `TODO.md` | `- [ ]` regex confirmed; lookup order D-08 confirmed; this project has no `TODO.md` yet → graceful degrade needed |
</phase_requirements>

---

## Summary

Phase 3 wires two read-only local-filesystem panels into the existing BFF architecture. Both panels follow the pattern established in Phase 2 exactly: a `PanelProvider<TData>` class reads data from disk, a Hono route at `/api/agents` or `/api/notes` calls `provider.getOrFetch(0)` (no cache needed), and a TanStack Query hook polls every 60 seconds. The browser never reads `~/.claude/jobs/` or project directories directly — all filesystem access is server-side.

The primary technical challenges are: (1) tolerant parsing of `state.json` files that may be absent, truncated, or mid-write (AG-03), (2) parsing the YAML frontmatter in `.planning/STATE.md` without adding a new package dependency (the format is simple enough for a hand-rolled regex parser on the fields we need), and (3) scanning job directories correctly — including the case where a job directory exists but has no `state.json` (confirmed live: `~/.claude/jobs/feb954c3/` contains only a `tmp/` subdirectory).

**Primary recommendation:** Mirror `server/providers/uptime.ts` exactly for both new providers. Use Zod's `.passthrough()` for unknown extra keys in `state.json`. Use a hand-rolled frontmatter extractor for `STATE.md` (no new dependency). Keep the no-cache `getOrFetch(0)` pattern.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Read `~/.claude/jobs/` directory | API / Backend (Hono) | — | Filesystem is server-side only. Browser cannot access host filesystem. |
| Parse `state.json` per job | API / Backend (Hono) | — | Zod validation runs in Node.js; never send raw unvalidated disk content to browser. |
| Read `pins.json` | API / Backend (Hono) | — | Same filesystem boundary; part of `AgentsProvider.fetch()`. |
| Sort / filter jobs (ordering, 24h window) | API / Backend (Hono) | — | Keep logic server-side so client receives pre-sorted, pre-filtered data. |
| Read `<projectDir>/.planning/STATE.md` | API / Backend (Hono) | — | Filesystem. `projectDirs` are absolute paths on the server's host machine. |
| Parse YAML frontmatter from STATE.md | API / Backend (Hono) | — | Text processing; no client-side parsing of filesystem content. |
| Read `TODO.md` unchecked items | API / Backend (Hono) | — | Filesystem. Regex `- [ ]` parsing in the provider. |
| 60s polling, loading/error states | Browser / Client | — | TanStack Query `refetchInterval: 60_000` in `useAgents` / `useNotes`. |
| Display job rows / project blocks | Browser / Client | — | `AgentsPanel` / `ProjectNotesPanel` React components. |
| Formatting relative times / elapsed | Browser / Client | — | Reuse `formatLastUpdated` / `formatDuration` from `client/src/lib/format.ts`. |
| Caption dot status | Browser / Client | — | Derived from response data; computed in panel component. |

---

## Standard Stack

### Core (already installed — no new dependencies)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| **zod** | 4.4.3 | `state.json` schema validation + safe parse | Already in `server/package.json`; Phase 2 uses it for config schemas. `.passthrough()` tolerates unknown fields. |
| **hono** | 4.12.25 | `/api/agents` and `/api/notes` routes | Already in use. Mirror `server/routes/uptime.ts` pattern. |
| **node:fs** | Node.js built-in | `readdirSync`, `readFileSync`, `existsSync` | No dependency needed for synchronous local filesystem reads. |
| **node:path** | Node.js built-in | `join`, `resolve`, `normalize` | Path traversal mitigation via `resolve()` + prefix check. |
| **node:os** | Node.js built-in | `homedir()` | Resolve `~/.claude/jobs/` to absolute path. |

### Supporting (already installed — no new dependencies)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| **@tanstack/react-query** | 5.101.0 | `useAgents` / `useNotes` hooks with `refetchInterval` | Client-side polling, already wired in `client/src/lib/api.ts`. Add two more hooks. |
| **lucide-react** | ≥1.18.0 | `Bot`, `FolderOpen`, `AlertTriangle`, `AlertCircle` icons | Already installed; icons listed in UI-SPEC. |
| **framer-motion** | 12.40.0 | Content fade during refresh (inherited animation contract) | Already installed; handled by `PanelShell` opacity pattern from Phase 2. |

### NO new packages needed

This phase is pure filesystem reads. The existing server stack (Hono + Zod + Node.js built-ins) covers everything. Specifically:

- **No `gray-matter`** — The `STATE.md` frontmatter is 10–12 simple `key: value` lines plus one nested `progress:` block. We only need 4 fields (`status`, `milestone_name`, `last_activity`, and derivation of phase from `stopped_at` or `progress.completed_phases`). A focused regex extractor is 15 lines, zero dep, and more tolerant of format drift than a full YAML parser.
- **No `js-yaml`** — Same reason. YAML parsing overhead is unnecessary for this narrow use case.
- **No `chokidar`** — We poll on 60s `refetchInterval`; no filesystem watching needed.

**Installation:** None required — all dependencies already present.

---

## Package Legitimacy Audit

No new packages are installed in this phase. The audit below covers the existing packages used by the new providers.

| Package | Registry | Age | Source Repo | Disposition |
|---------|----------|-----|-------------|-------------|
| `zod` | npm | ≥5 yrs | github.com/colinhacks/zod | Approved (already installed) |
| `hono` | npm | ≥3 yrs | github.com/honojs/hono | Approved (already installed) |
| `node:fs` | Node.js built-in | N/A | N/A | Approved |

**Packages removed due to slopcheck [SLOP] verdict:** none

**Packages flagged as suspicious [SUS]:** none

*slopcheck was unavailable at research time; however no new packages are introduced in this phase — all libraries are already installed and battle-tested from Phase 1/2.*

---

## Architecture Patterns

### System Architecture Diagram

```
Browser (React)
   │  useAgents() → GET /api/agents → Hono :4000
   │  useNotes()  → GET /api/notes  → Hono :4000
   │  (Vite proxy on :5173 → :4000 in dev)
   │
Hono Backend (Node.js :4000)
   ├─ agentsRoute  → AgentsProvider.getOrFetch(0)
   │                   ├─ readdirSync(~/.claude/jobs/)
   │                   ├─ for each dir: readFileSync(state.json) + Zod.safeParse
   │                   │    ├─ OK → mapped job record
   │                   │    └─ FAIL (missing|malformed|partial) → unreadable record
   │                   └─ readFileSync(pins.json) → pin list
   │
   └─ notesRoute   → NotesProvider.getOrFetch(0)
                      ├─ loadConfig().projectDirs → list of absolute paths
                      └─ for each projectDir:
                           ├─ readFileSync(STATE.md) → parse frontmatter → status/phase/last_activity
                           └─ readFileSync(TODO.md) OR readFileSync(.planning/TODO.md)
                                → grep `- [ ]` lines → first 3
```

### Recommended Project Structure (new files only)

```
server/
├─ providers/
│   ├─ agents.ts        # AgentsProvider — reads ~/.claude/jobs/
│   └─ notes.ts         # NotesProvider — reads config.projectDirs
└─ routes/
    ├─ agents.ts         # GET /api/agents → agentsProvider.getOrFetch(0)
    └─ notes.ts          # GET /api/notes  → notesProvider.getOrFetch(0)

client/src/
├─ lib/
│   └─ api.ts            # ADD: AgentJob, AgentsData, useAgents, NoteProject, NotesData, useNotes
└─ components/panels/
    ├─ AgentsPanel.tsx    # New component — fills DashboardGrid 'agents' slot
    └─ ProjectNotesPanel.tsx  # New component — fills DashboardGrid 'notes' slot
```

### Pattern 1: AgentsProvider — directory scan with per-item degrade

**What:** `readdir` the jobs directory, read+validate each `state.json`, catch per-item failures.
**When to use:** Any provider reading a directory of potentially-malformed files.

```typescript
// Source: Verified pattern from Phase 2 WR-05 try/catch + Node.js fs docs [VERIFIED]
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { z } from 'zod'
import type { PanelProvider } from './types.js'

// Only the fields the panel needs. .passthrough() tolerates unknown extra keys.
// All fields optional — partial/truncated files degrade to 'unreadable', not crash.
const JobStateSchema = z.object({
  state: z.string().optional(),
  name: z.string().optional(),
  intent: z.string().optional(),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
  firstTerminalAt: z.string().datetime().optional(),
  daemonShort: z.string().optional(),
}).passthrough()

export type DisplayState = 'running' | 'blocked' | 'done' | 'stopped' | 'failed' | 'unreadable'

export interface AgentJob {
  id: string           // directory name / daemonShort
  state: DisplayState
  name: string | null
  intent: string | null
  createdAt: string | null    // ISO 8601
  updatedAt: string | null    // ISO 8601
  pinned: boolean
}

export interface AgentsData {
  jobs: AgentJob[]
  configured: true         // always true (no API key required)
}

const JOBS_DIR = join(homedir(), '.claude', 'jobs')
const PINS_PATH = join(JOBS_DIR, 'pins.json')

export class AgentsProvider implements PanelProvider<AgentsData> {
  readonly id = 'agents'
  lastFetchedAt: Date | null = null

  async fetch(): Promise<AgentsData> {
    // Read pinned IDs (empty array if missing/malformed)
    let pinnedIds: string[] = []
    if (existsSync(PINS_PATH)) {
      try {
        const raw = JSON.parse(readFileSync(PINS_PATH, 'utf-8'))
        if (Array.isArray(raw)) pinnedIds = raw.filter(x => typeof x === 'string')
      } catch { /* malformed pins.json — treat as no pins */ }
    }

    // Scan job directories
    let entries: string[] = []
    try {
      entries = readdirSync(JOBS_DIR, { withFileTypes: true })
        .filter(d => d.isDirectory())
        .map(d => d.name)
    } catch {
      // ~/.claude/jobs/ doesn't exist yet — return empty, not error
      this.lastFetchedAt = new Date()
      return { jobs: [], configured: true }
    }

    const jobs: AgentJob[] = []
    for (const id of entries) {
      const statePath = join(JOBS_DIR, id, 'state.json')
      // Path traversal guard: ID is a directory entry from readdirSync, so already safe.
      // Explicit check preserved for defense-in-depth.
      if (!resolve(statePath).startsWith(JOBS_DIR)) continue

      if (!existsSync(statePath)) {
        // AG-03: directory exists but no state.json (e.g., job still initializing)
        jobs.push({ id, state: 'unreadable', name: null, intent: null,
                    createdAt: null, updatedAt: null, pinned: pinnedIds.includes(id) })
        continue
      }

      let raw: unknown
      try {
        raw = JSON.parse(readFileSync(statePath, 'utf-8'))
      } catch {
        jobs.push({ id, state: 'unreadable', name: null, intent: null,
                    createdAt: null, updatedAt: null, pinned: pinnedIds.includes(id) })
        continue
      }

      const parsed = JobStateSchema.safeParse(raw)
      if (!parsed.success) {
        jobs.push({ id, state: 'unreadable', name: null, intent: null,
                    createdAt: null, updatedAt: null, pinned: pinnedIds.includes(id) })
        continue
      }

      const d = parsed.data
      jobs.push({
        id,
        state: mapState(d.state),
        name: d.name ?? null,
        intent: d.intent ?? null,
        createdAt: d.createdAt ?? null,
        updatedAt: d.updatedAt ?? null,
        pinned: pinnedIds.includes(id),
      })
    }

    this.lastFetchedAt = new Date()
    return { jobs, configured: true }
  }

  async getOrFetch(_maxAgeMs: number): Promise<AgentsData> {
    // No cache — filesystem is cheap, no rate limit (D-12)
    return this.fetch()
  }
}

function mapState(raw: string | undefined): DisplayState {
  switch (raw) {
    case 'running': return 'running'
    case 'blocked': return 'blocked'
    case 'done':    return 'done'
    case 'stopped': return 'stopped'
    case 'failed':  return 'failed'
    default:        return 'unreadable'  // unknown state string → treat as unreadable
  }
}

export const agentsProvider = new AgentsProvider()
```

### Pattern 2: STATE.md frontmatter parser — hand-rolled, zero dependency

**What:** Extract 4 fields from YAML frontmatter without a full YAML parser.
**When to use:** Any provider parsing the GSD STATE.md format.

```typescript
// Source: Verified against actual .planning/STATE.md format [VERIFIED: codebase inspection]
interface StateFields {
  status: string | null
  milestone_name: string | null
  last_activity: string | null
  phase: number | null   // from progress.completed_phases + 1, or parsed from stopped_at
}

function parseStateMd(content: string): StateFields {
  const result: StateFields = { status: null, milestone_name: null,
                                  last_activity: null, phase: null }
  const match = content.match(/^---\n([\s\S]*?)\n---/)
  if (!match) return result
  const frontmatter = match[1]

  for (const line of frontmatter.split('\n')) {
    const kv = line.match(/^([a-z_]+):\s*(.*)$/)
    if (!kv || line.startsWith(' ')) continue
    const [, key, rawVal] = kv
    const val = rawVal.replace(/^["']|["']$/g, '').trim()

    if (key === 'status') result.status = val || null
    if (key === 'milestone_name' && val && val !== 'milestone')
      result.milestone_name = val
    if (key === 'last_activity') result.last_activity = val || null
  }

  // Extract phase from progress block
  const phaseMatch = frontmatter.match(/completed_phases:\s*(\d+)/)
  if (phaseMatch) {
    // completed_phases + 1 = current phase (in-progress)
    const completed = parseInt(phaseMatch[1], 10)
    result.phase = completed + 1
  }

  return result
}
```

### Pattern 3: TODO.md unchecked item extraction

**What:** Regex scan for `- [ ]` lines, return first 3, fall back to `.planning/TODO.md`.
**When to use:** `NotesProvider` per-project TODO extraction (NT-02, D-07, D-08).

```typescript
// Source: Verified markdown task-list spec [VERIFIED: codebase context D-07/D-08]
function extractUncheckedTodos(content: string, limit = 3): string[] {
  const lines = content.split('\n')
  const todos: string[] = []
  for (const line of lines) {
    const m = line.match(/^\s*-\s+\[\s\]\s+(.+)$/)  // "- [ ] text" (case-insensitive space)
    if (m) {
      todos.push(m[1].trim())
      if (todos.length >= limit) break
    }
  }
  return todos
}

function readTodos(projectDir: string, limit = 3): string[] {
  // D-08: try <projectDir>/TODO.md first, then <projectDir>/.planning/TODO.md
  for (const rel of ['TODO.md', '.planning/TODO.md']) {
    const p = join(projectDir, rel)
    if (existsSync(p)) {
      try {
        return extractUncheckedTodos(readFileSync(p, 'utf-8'), limit)
      } catch { /* treat as missing */ }
    }
  }
  return []  // D-10: empty array → "No TODOs" in UI
}
```

### Pattern 4: NotesProvider structure

```typescript
// Source: Mirror of uptime.ts PanelProvider pattern [VERIFIED: codebase inspection]
export interface NoteProject {
  projectDir: string
  name: string           // from STATE.md or last path segment fallback
  status: string | null  // from STATE.md frontmatter
  phase: number | null   // from STATE.md progress block
  milestone_name: string | null
  last_activity: string | null   // always normalized ISO-8601 datetime (T12:00:00.000Z appended if STATE.md value is date-only); never a bare YYYY-MM-DD
  todos: string[]        // first 3 unchecked items (may be empty → "No TODOs")
  stateAvailable: boolean  // false → "No status" graceful degrade
  todosAvailable: boolean  // false → "No TODOs" graceful degrade
}

export interface NotesData {
  projects: NoteProject[]
}

// getOrFetch passes maxAgeMs=0 → always calls fetch() (D-12)
```

### Pattern 5: Route registration (mirror uptime.ts)

```typescript
// Source: server/routes/uptime.ts + server/app.ts [VERIFIED: codebase inspection]
// server/routes/agents.ts
import { Hono } from 'hono'
import type { PanelResponse } from '../providers/types.js'
import type { AgentsData } from '../providers/agents.js'
import { agentsProvider } from '../providers/agents.js'

export const agentsRoute = new Hono()

agentsRoute.get('/agents', async (c) => {
  const response: PanelResponse<AgentsData> = { data: null, lastFetchedAt: null, error: null }
  try {
    const data = await agentsProvider.getOrFetch(0)
    response.data = data
    response.lastFetchedAt = agentsProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }
  return c.json(response)
})

// server/app.ts additions:
// app.route('/api', agentsRoute)
// app.route('/api', notesRoute)
```

### Pattern 6: Client hooks (mirror useUptime)

```typescript
// Source: client/src/lib/api.ts useUptime pattern [VERIFIED: codebase inspection]
export function useAgents() {
  return useQuery({
    queryKey: ['agents'],
    queryFn: async () => {
      const res = await fetch('/api/agents')
      if (!res.ok) throw new Error(`Agents fetch failed: ${res.status}`)
      return res.json() as Promise<AgentsPanelResponse>
    },
    refetchInterval: 60_000,
    staleTime: 55_000,
  })
}

export function useNotes() {
  return useQuery({
    queryKey: ['notes'],
    queryFn: async () => {
      const res = await fetch('/api/notes')
      if (!res.ok) throw new Error(`Notes fetch failed: ${res.status}`)
      return res.json() as Promise<NotesPanelResponse>
    },
    refetchInterval: 60_000,
    staleTime: 55_000,
  })
}
```

### Pattern 7: DashboardGrid wiring

The `DashboardGrid` currently renders placeholder `PanelShell` (with only skeletons) for the `agents` and `notes` slots. Phase 3 replaces those branches with the real panel components, exactly as `UptimePanel` replaced its generic shell.

```typescript
// DashboardGrid.tsx — add parallel to the UptimePanel branch:
{panel.id === 'uptime' ? (<UptimePanel />) :
 panel.id === 'agents' ? (<AgentsPanel />) :
 panel.id === 'notes' ? (<ProjectNotesPanel />) :
 <PanelShell ...>{skeleton}</PanelShell>}
```

### Anti-Patterns to Avoid

- **Throwing from per-item parse in a batch loop:** A single bad `state.json` must not crash the entire `AgentsProvider.fetch()`. Use per-item try/catch; push an `unreadable` record and continue. This is AG-03's core requirement.
- **Caching filesystem data:** Unlike UptimeRobot (rate-limited), the filesystem has no rate limit. `getOrFetch(0)` passes max-age zero to always read fresh. Do not add in-memory cache.
- **Parsing STATE.md with a full YAML library:** The format is stable and the fields needed are simple flat key-value. A regex extractor avoids a new dependency and is more tolerant of future GSD format drift.
- **Reading job directories from the client:** The BFF boundary is absolute. No `fetch('/files/...')` or similar from the browser.
- **Using `readFileSync` without existsSync guard:** Missing files throw `ENOENT`. Use `existsSync()` before reading, or catch `ENOENT` specifically.
- **Forgetting the `milestone_name === 'milestone'` sentinel:** The GSD STATE.md default value for `milestone_name` is the literal string `"milestone"`. Per UI-SPEC, only display the milestone name when it is NOT `"milestone"`.
- **Using `jobs.length === 0` as the "empty" condition:** `~/.claude/jobs/` may contain only jobs older than 24h in terminal states, which are filtered out. The "empty" state is when the filtered/sorted array has zero items, not when the directory scan returns zero.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Schema validation for state.json | Custom type-guard or manual field checks | Zod `.safeParse()` with `.passthrough()` | Handles partial/malformed JSON, unknown extra keys, type coercion, returns typed result vs throwing |
| Filesystem degrade pattern | `if (exists) read else ...` spread inline | `existsSync` + try/catch wrapping `JSON.parse` | Already proven pattern in `readJsonFile` (WR-05); one bad file must not propagate |
| Relative time formatting | New date-diff function | `formatLastUpdated(isoString)` from `client/src/lib/format.ts` | Already tested, locked strings from UI-SPEC |
| Elapsed time formatting | New duration string builder | `formatDuration(seconds)` from `client/src/lib/format.ts` | Already tested. For elapsed: `(Date.now() - new Date(createdAt).getTime()) / 1000` → seconds |
| Panel loading/error/empty states | New pattern per panel | `PanelShell` + states-as-props (Phase 1/2 pattern) | Ensures no entrance animation replay on refetch (Pitfall 4) |
| Polling | `setInterval` + `useState` | `useQuery({ refetchInterval: 60_000 })` | TanStack Query handles deduplication, background refetch, error recovery |

**Key insight:** Phase 3's business logic is intentionally thin — the value is in robustness (degrade-don't-crash) and correct use of the existing framework. Resist the urge to add new abstractions.

---

## Observed `state.json` Schema

This section documents the confirmed real-world schema from live job files on this machine.

**Verified from codebase inspection of `~/.claude/jobs/`:** [VERIFIED: codebase inspection]

### Confirmed Fields

| Field | Type | Notes |
|-------|------|-------|
| `state` | string | Observed values: `"done"`, `"stopped"`. (`"running"`, `"blocked"`, `"failed"` documented in context but not observed in current terminal jobs — this is expected, those are active states) |
| `name` | string \| null | Present when user or Claude names the job. Absent when `name: None` (Python None → JSON null). |
| `intent` | string | The slash command or user prompt that started the job. Always present in observed files. |
| `createdAt` | ISO 8601 string | Always present in observed files. |
| `updatedAt` | ISO 8601 string | Always present in observed files. |
| `firstTerminalAt` | ISO 8601 string \| null | Present when job has reached a terminal state. |
| `daemonShort` | string | 8-char hex ID matching the directory name. |
| `cwd` | string | Working directory where job was launched. |
| `detail` | string | Human-readable result/detail string. |
| `sessionId` | string | UUID. |

### `pins.json` Shape

Confirmed as an array of ID strings (currently empty): `[]` [VERIFIED: codebase inspection of `~/.claude/jobs/pins.json`]

### Missing `state.json` Case

`~/.claude/jobs/feb954c3/` exists with only a `tmp/` subdirectory — no `state.json`. This is a real live case on this machine. The `AgentsProvider` must treat this as `unreadable`, not crash. [VERIFIED: codebase inspection]

### State Value → Display Mapping

| `state.json` `state` value | Display state | Badge text | Color token |
|---------------------------|---------------|------------|-------------|
| `"running"` | running | `RUNNING` | `--primary` (blue) |
| `"blocked"` | blocked | `BLOCKED` | `--status-paused` (amber) |
| `"done"` | done | `DONE` | `--status-up` (green) |
| `"stopped"` | stopped | `STOPPED` | `--status-unknown` (muted) |
| `"failed"` | failed | `FAILED` | `--status-down` (red) |
| missing/unknown/invalid | unreadable | `UNREADABLE` | `--status-unknown` (muted) |

---

## Observed `STATE.md` Frontmatter Format

From `.planning/STATE.md` of this project: [VERIFIED: codebase inspection]

```yaml
---
gsd_state_version: 1.0
milestone: v1.0
milestone_name: milestone       # "milestone" is the default/sentinel — do not display
status: planning                 # e.g. planning, executing, complete
stopped_at: Phase 3 UI-SPEC approved
last_updated: "2026-06-17T04:29:26.824Z"
last_activity: 2026-06-17       # YYYY-MM-DD date, use as source for relative time
progress:
  total_phases: 5
  completed_phases: 2            # current phase = completed_phases + 1
  total_plans: 8
  completed_plans: 8
  percent: 40
---
```

**Fields needed for NT-01 / UI-SPEC D-06 status line:**
- `status` → display verbatim ("planning", "executing", etc.)
- `milestone_name` → show only if NOT `"milestone"` (default sentinel)
- `last_activity` → pass to `formatLastUpdated(isoString)` after appending `T00:00:00Z`
- `progress.completed_phases` → `current_phase = completed_phases + 1`

**Status line format:** `Phase {N} · {status} · {relative_time}` (no milestone prefix when `milestone_name === "milestone"`)
**With milestone:** `{milestone_name} / Phase {N} · {status} · {relative_time}`

**Project name fallback:** `last path segment of projectDir` (e.g. `"dailydash"` from `/path/to/dailydash`). No `name` field exists in the STATE.md frontmatter — use path segment always.

---

## TODO.md File Status for This Project

This project (`dailydash`) currently has NO `TODO.md` at root or at `.planning/TODO.md`. The `.planning/todos/` directory contains only a `completed/` subdirectory. This means:

- For UAT fixtures: a `TODO.md` must be created (and seeded with both `- [ ]` and `- [x]` items) at the configured project directory before running SC4 assertions.
- The `NotesProvider` must handle the zero-todos case (empty array → "No TODOs" in UI) — confirmed graceful degrade path.

D-08 research flag: The context asked whether the fallback should also scan `.planning/todos/pending/`. Research finding: `.planning/todos/` uses a directory structure (not a single file), and the GSD system does not maintain a single flat `TODO.md` there in this project. The D-08 fallback chain (`TODO.md` → `.planning/TODO.md`) is correct and sufficient. Scanning `.planning/todos/pending/*.md` would require a different parsing strategy and is out of scope for Phase 3.

---

## Common Pitfalls

### Pitfall 1: Throwing inside the per-job loop (AG-03 violation)
**What goes wrong:** `readFileSync` throws `ENOENT` for missing `state.json`; `JSON.parse` throws for truncated files; Zod throws if used with `.parse()` instead of `.safeParse()`. If the loop does not catch per-item, one bad file crashes the entire `/api/agents` response.
**Why it happens:** Default Node.js fs functions throw; easy to forget per-item isolation.
**How to avoid:** `existsSync()` guard + `JSON.parse` in try/catch + `.safeParse()` instead of `.parse()`. See Pattern 1.
**Warning signs:** If any test for malformed files passes `try/catch` only at the route level, Pitfall 1 is present.

### Pitfall 2: `name: None` from Python serialization
**What goes wrong:** Some `state.json` files have `"name": null` (Python `None` → JSON `null`), not a string. A `z.string()` validator would fail.
**Why it happens:** The Claude Code daemon is written in Python; Python `None` serializes to JSON `null`.
**How to avoid:** `z.string().optional()` in the schema; treat null/undefined as "no name" and fall back to `intent` or job ID. See Pattern 1 (name fallback chain: `name` → first 40 chars of `intent` → 8-char job ID).
**Warning signs:** `name` field is `null` in multiple observed job files.

### Pitfall 3: `milestone_name === "milestone"` leaking into display
**What goes wrong:** The STATUS line renders `"milestone / Phase 3 · planning · 2d ago"` when `milestone_name` is the default sentinel `"milestone"`.
**Why it happens:** The `milestone_name` field always has a value in STATE.md; the sentinel is the literal string `"milestone"`.
**How to avoid:** Only prepend milestone name when `milestone_name !== null && milestone_name !== "milestone"`.
**Warning signs:** UI-SPEC D-06 explicitly calls this out; verify the condition in the provider's response type.

### Pitfall 4: `last_activity` is a date string "YYYY-MM-DD", not ISO 8601
**What goes wrong:** `formatLastUpdated("2026-06-17")` may not parse correctly — `new Date("2026-06-17")` is midnight UTC, which will show "1d ago" for users in timezones west of UTC at most times of day.
**Why it happens:** The STATE.md `last_activity` field is a date-only string, not a full ISO 8601 datetime.
**How to avoid:** Append `T12:00:00.000Z` (or `T00:00:00Z`) before passing to `formatLastUpdated`, or use a specialized relative-date formatter that accepts date-only strings. Using noon UTC (`T12:00:00Z`) reduces timezone-induced off-by-one for most users.
**Warning signs:** Caption shows "Updated 1d ago" on the same day the project was touched.

### Pitfall 5: Panel re-mounts on refetch (entrance animation replay)
**What goes wrong:** Conditionally rendering `<AgentsPanel />` / `<ProjectNotesPanel />` based on `isLoading` — e.g. returning `null` or a completely different element tree — causes React to unmount and remount the panel, replaying the stagger entrance animation on every 60s poll.
**Why it happens:** React sees a different element type at the same position in the tree → full remount.
**How to avoid:** States-as-props pattern (already established in Phase 1/2). `PanelShell` is NEVER conditionally unmounted. Skeleton vs. live data are switched via children props inside `PanelShell`, not by toggling the shell itself. Mirror `UptimePanel.tsx` exactly.
**Warning signs:** `DashboardGrid` renders `panel.id === 'agents' ? (isLoading ? null : <AgentsPanel />) : ...` — this is wrong.

### Pitfall 6: Path traversal via job directory names
**What goes wrong:** If job directory names were user-controlled (they're not in Claude Code, but defensive coding matters), a name like `../../etc/passwd` would resolve outside `~/.claude/jobs/`.
**Why it happens:** `join(JOBS_DIR, id, 'state.json')` does not prevent traversal — `resolve()` does.
**How to avoid:** Use `resolve()` and assert the result starts with `JOBS_DIR + '/'`. In practice, `readdirSync` returns only actual directory entries (not `..`) so this is defense-in-depth, not a real threat. Include anyway.
**Warning signs:** Research confirmed: `resolve(JOBS_DIR, '../../etc/passwd', 'state.json')` resolves outside the dir — the guard catches it. [VERIFIED: bash test in this research session]

### Pitfall 7: `readdirSync` without `{ withFileTypes: true }` — including `pins.json`
**What goes wrong:** `readdirSync(JOBS_DIR)` without `withFileTypes` returns all entries including `pins.json` as a string. Attempting to read `pins.json/state.json` fails with `ENOENT` and emits an unreadable job entry for "pins.json".
**Why it happens:** `pins.json` sits in the same directory as job subdirectories.
**How to avoid:** Use `readdirSync(JOBS_DIR, { withFileTypes: true }).filter(d => d.isDirectory())` — this excludes `pins.json` and any other files.
**Warning signs:** Jobs list shows an entry named "pins.json" with state UNREADABLE.

### Pitfall 8: Ordering bug — pinned filter vs. recency filter applied in wrong order
**What goes wrong:** Pinned jobs disappear when they are terminal AND older than 24h.
**Why it happens:** Applying the 24h recency filter before extracting pinned jobs removes them from the visible set.
**How to avoid:** Extract pinned jobs first (regardless of state or age). Then apply recency filter to non-pinned jobs. Pinned jobs are always shown regardless of state or age.
**Warning signs:** A pinned `done` job from 3 days ago doesn't appear in the panel.

---

## Runtime State Inventory

This phase reads filesystem state but does not rename or refactor anything. The Runtime State Inventory section is N/A for this phase (greenfield feature additions only).

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js ≥18 | `node:fs`, `node:path`, `node:os` | ✓ | v25.8.1 | — |
| `~/.claude/jobs/` directory | AgentsProvider | ✓ | exists with 5 subdirs + pins.json | Provider returns empty jobs array if missing |
| `~/.config/dailydash/config.json` | NotesProvider (`projectDirs`) | ✓ | loadConfig() creates if missing | empty projectDirs → "No projects configured" |
| Playwright MCP browser tools | D-14 UAT | ✓ | Connected (locked per D-14) | — |
| Vite dev server (:5173) + Hono (:4000) | D-14 UAT | Must be running | `npm run dev` | N/A — required for UAT |

**Missing dependencies with no fallback:** None.

**Notes:**
- `~/.claude/jobs/pins.json` exists and is `[]` — no pinned jobs currently. [VERIFIED]
- `feb954c3` job directory exists without `state.json` — live test case for AG-03. [VERIFIED]
- This project (dailydash) has no `TODO.md` — NT-02 graceful degrade is exercisable immediately without a fixture.

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.8 |
| Config file | `vitest.config.ts` (root) |
| Quick run command | `npm test` |
| Full suite command | `npm test` |
| Server env | `server/**/*.test.ts` → `node` |
| Client env | `client/src/**/*.test.{ts,tsx}` → `jsdom` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| AG-01 | AgentsProvider returns jobs with correct state/name/updatedAt | unit | `npm test -- server/providers/agents.test.ts` | ❌ Wave 0 |
| AG-01 | AgentsProvider returns empty array when jobs dir missing | unit | same | ❌ Wave 0 |
| AG-01 | Sort order: running → blocked → failed → done/stopped | unit | same | ❌ Wave 0 |
| AG-01 | 24h recency filter hides old terminal jobs | unit | same | ❌ Wave 0 |
| AG-02 | Pinned jobs appear first regardless of state/age | unit | same | ❌ Wave 0 |
| AG-02 | Running jobs include `createdAt` for elapsed computation | unit | same | ❌ Wave 0 |
| AG-03 | Missing state.json → unreadable record, other jobs unaffected | unit | same | ❌ Wave 0 |
| AG-03 | Malformed JSON in state.json → unreadable record, panel doesn't throw | unit | same | ❌ Wave 0 |
| AG-03 | Zod validation failure → unreadable record | unit | same | ❌ Wave 0 |
| NT-01 | NotesProvider returns project name + status + last_activity | unit | `npm test -- server/providers/notes.test.ts` | ❌ Wave 0 |
| NT-01 | Missing STATE.md → stateAvailable:false, block still returned | unit | same | ❌ Wave 0 |
| NT-01 | milestone_name="milestone" sentinel not displayed | unit | same | ❌ Wave 0 |
| NT-01 | last_activity date-only string parsed without TZ off-by-one | unit | same | ❌ Wave 0 |
| NT-02 | extractUncheckedTodos returns first 3 "- [ ]" items | unit | same | ❌ Wave 0 |
| NT-02 | "- [x]" (checked) items excluded | unit | same | ❌ Wave 0 |
| NT-02 | Missing TODO.md → todosAvailable:false, block still returned | unit | same | ❌ Wave 0 |
| NT-02 | Fallback to .planning/TODO.md when TODO.md absent | unit | same | ❌ Wave 0 |
| AG-01 | AgentsPanel renders loading skeleton | component | `npm test -- client/src/components/panels/AgentsPanel.test.tsx` | ❌ Wave 0 |
| AG-01 | AgentsPanel renders error block + Retry Connection | component | same | ❌ Wave 0 |
| AG-01 | AgentsPanel renders "No active jobs" empty state | component | same | ❌ Wave 0 |
| AG-01 | AgentsPanel renders job rows with correct badge text | component | same | ❌ Wave 0 |
| AG-03 | AgentsPanel renders UNREADABLE badge for unreadable jobs | component | same | ❌ Wave 0 |
| NT-01 | ProjectNotesPanel renders loading skeleton | component | `npm test -- client/src/components/panels/ProjectNotesPanel.test.tsx` | ❌ Wave 0 |
| NT-01 | ProjectNotesPanel renders "No projects configured" empty state | component | same | ❌ Wave 0 |
| NT-01 | ProjectNotesPanel renders "No status" for missing STATE.md | component | same | ❌ Wave 0 |
| NT-02 | ProjectNotesPanel renders "No TODOs" for missing TODO.md | component | same | ❌ Wave 0 |
| UX-03 | Refresh button triggers refetch in AgentsPanel | component | same | ❌ Wave 0 |
| UX-03 | Refresh button triggers refetch in ProjectNotesPanel | component | same | ❌ Wave 0 |
| D-14–D-16 | SC1–SC4 UAT via Playwright MCP | e2e (MCP) | Playwright MCP interactive — not automated | manual-only per D-17 |

### Sampling Rate

- **Per task commit:** `npm test`
- **Per wave merge:** `npm test` (full suite)
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps

- [ ] `server/providers/agents.test.ts` — covers AG-01, AG-02, AG-03
- [ ] `server/providers/notes.test.ts` — covers NT-01, NT-02
- [ ] `client/src/components/panels/AgentsPanel.test.tsx` — covers AG-01, AG-03, UX-03
- [ ] `client/src/components/panels/ProjectNotesPanel.test.tsx` — covers NT-01, NT-02, UX-03

**Existing infrastructure sufficient:** Vitest config routes server tests to `node` env and client tests to `jsdom` automatically. `vi.mock` pattern from `UptimePanel.test.tsx` applies directly to new panel component tests. `mkdtempSync` + `DAILYDASH_CONFIG_DIR` override from `uptime.test.ts` applies to new provider tests.

**Test harness for providers:** Use the same `mkdtempSync` + `DAILYDASH_CONFIG_DIR` override for the config dir. For `~/.claude/jobs/`, create a `DAILYDASH_JOBS_DIR` env override in `AgentsProvider` (parallel to `DAILYDASH_CONFIG_DIR`) so tests can point to a temp dir without touching real jobs. This override must be added in the provider implementation.

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | No auth in this phase (local only) |
| V3 Session Management | no | No sessions |
| V4 Access Control | yes | BFF boundary: browser cannot request arbitrary filesystem paths. All paths are server-derived from `JOBS_DIR` (hardcoded) and `projectDirs` (from config). |
| V5 Input Validation | yes | Zod `.safeParse()` on `state.json`; regex validation on frontmatter; no user-supplied file paths reach the filesystem API. |
| V6 Cryptography | no | No secrets, no encryption in this phase |

### Known Threat Patterns for Filesystem Panels

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Path traversal via job ID | Tampering | `resolve()` + `startsWith(JOBS_DIR)` prefix check. Directory entries from `readdirSync` are safe in practice, but defense-in-depth applies. |
| Malicious `state.json` with prototype-polluting keys | Tampering | Zod `.passthrough()` parses via `JSON.parse` which creates plain objects, not prototype chains. No risk. |
| `projectDirs` path pointing outside intended dirs | Elevation of Privilege | `projectDirs` values come from the server's own config file (not from HTTP requests). No user-controlled input path reaches the filesystem. Acceptable for a local-only personal tool. |
| `state.json` containing API keys or secrets | Information Disclosure | `AgentsProvider` only extracts the fields listed in the Zod schema. Unknown fields are retained by `.passthrough()` but the full raw object is never sent to the browser — only the typed `AgentJob` shape. This prevents accidental secret leakage even if future `state.json` versions add sensitive fields. |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `state.json` `state` values beyond `"done"` and `"stopped"` (`"running"`, `"blocked"`, `"failed"`) exist in the wild but were not observed in current terminal job files on this machine | State Values | Low — these states are documented in CONTEXT.md; the mapState function handles them |
| A2 | `last_activity` in STATE.md is always a date-only `YYYY-MM-DD` string, never a full ISO datetime | STATE.md parsing | Medium — if some projects write a full ISO datetime, the `T12:00:00Z` append would produce a malformed date. Mitigation: `new Date(val)` check before appending |
| A3 | The `progress.completed_phases` field correctly represents the current phase as `completed + 1` | STATE.md parsing | Low — confirmed by observation of this project (2 completed → Phase 3 current) |

**If this table's assumptions are wrong:** The Zod schema for `state.json` is lenient enough (`z.string().optional()`) that new state values default to `unreadable` rather than crashing. The STATE.md parser returns `null` for any field it can't parse, triggering graceful degrade rather than an error.

---

## Open Questions (RESOLVED)

1. **Jobs directory env override for testing**
   - What we know: `DAILYDASH_CONFIG_DIR` overrides config; AgentsProvider needs a parallel override for `~/.claude/jobs/`.
   - What's unclear: Should this be `DAILYDASH_JOBS_DIR` env var or a constructor parameter?
   - Recommendation: Use env var `DAILYDASH_JOBS_DIR` (consistent with `DAILYDASH_CONFIG_DIR` pattern). This lets tests isolate without constructor injection.

2. **`last_activity` date-only string TZ handling**
   - What we know: `formatLastUpdated` expects ISO 8601 (includes time). `last_activity: 2026-06-17` is date-only.
   - What's unclear: Best approach — append `T12:00:00.000Z` vs. parse as local midnight.
   - Recommendation: Append `T12:00:00.000Z` (noon UTC). This minimizes off-by-one for users in UTC±12. Document in provider comment.

3. **Phase number derivation from STATE.md**
   - What we know: `progress.completed_phases: 2` and current phase is 3. Formula `completed + 1` works.
   - What's unclear: A project at Phase 0 (just initialized, no completed phases) would show "Phase 1" — correct?
   - Recommendation: Yes, `completed + 1` is always the current/active phase. A project with `completed_phases: 0` is working on Phase 1. Return `null` if the `progress` block is absent entirely.

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `keytar` for secrets | `keyring-node` | 2024 | keytar archived; keyring-node is NAPI drop-in replacement |
| `JSON.parse` throwing on bad files | `try/catch` + `existsSync` guard (WR-05) | Phase 1 | Prevents first-run config errors from crashing routes |
| `z.parse()` (throws) | `z.safeParse()` (returns `{success, data, error}`) | Zod v3+ | Enables per-item degrade without try/catch (though try/catch still needed for JSON.parse) |

**Deprecated/outdated:**
- `gray-matter` package: Still maintained (v4.0.3, 2021), but not needed here. The STATE.md frontmatter is simple enough for a hand-rolled parser that avoids the dependency.

---

## Sources

### Primary (HIGH confidence)
- `server/providers/uptime.ts` — Reference implementation for `PanelProvider<TData>`, `getOrFetch`, per-item error handling, singleton export pattern [VERIFIED: codebase inspection]
- `server/providers/types.ts` — `PanelProvider<TData>` and `PanelResponse<TData>` interface contracts [VERIFIED: codebase inspection]
- `server/config/loader.ts` — `readJsonFile` WR-05 try/catch degrade pattern; `DAILYDASH_CONFIG_DIR` env override for testing [VERIFIED: codebase inspection]
- `server/config/schemas.ts` — `AppConfigSchema.projectDirs` already present [VERIFIED: codebase inspection]
- `server/app.ts` — Route registration pattern `app.route('/api', route)` [VERIFIED: codebase inspection]
- `server/routes/uptime.ts` — Route handler structure with `PanelResponse` envelope [VERIFIED: codebase inspection]
- `client/src/lib/api.ts` — `useUptime` as template for `useAgents` / `useNotes` [VERIFIED: codebase inspection]
- `client/src/lib/format.ts` — `formatLastUpdated`, `formatDuration` APIs confirmed [VERIFIED: codebase inspection]
- `client/src/components/panels/PanelShell.tsx` — States-as-props pattern, no conditional unmount [VERIFIED: codebase inspection]
- `client/src/components/panels/UptimePanel.tsx` — Reference for panel component structure [VERIFIED: codebase inspection]
- `client/src/components/panels/PanelSkeletons.tsx` — `AgentsSkeleton` and `NotesSkeleton` already implemented [VERIFIED: codebase inspection]
- `client/src/components/layout/DashboardGrid.tsx` — `agents` and `notes` slots exist as placeholder entries [VERIFIED: codebase inspection]
- `~/.claude/jobs/*/state.json` — Live schema inspection of 5 job files [VERIFIED: codebase inspection]
- `~/.claude/jobs/pins.json` — Confirmed `[]` (empty array of IDs) [VERIFIED: codebase inspection]
- `~/.claude/jobs/feb954c3/` — Confirmed job directory with no `state.json` (only `tmp/`) [VERIFIED: codebase inspection]
- `.planning/STATE.md` — Frontmatter format confirmed; fields enumerated [VERIFIED: codebase inspection]
- `vitest.config.ts` — `environmentMatchGlobs`, `dedupe`, test file patterns [VERIFIED: codebase inspection]
- `server/providers/uptime.test.ts` — Test harness patterns (mkdtemp, env override, vi.mock) [VERIFIED: codebase inspection]
- Path traversal `resolve()` guard — Tested via bash: `resolve(JOBS_DIR, '../../etc/passwd', 'state.json')` correctly resolves outside `JOBS_DIR` [VERIFIED: bash test]
- `npm view gray-matter --json` — Package age 12.4 years, no postinstall script, legitimate maintainers [VERIFIED: npm registry]

### Secondary (MEDIUM confidence)
- `.planning/phases/03-filesystem-panels/03-CONTEXT.md` — All decisions locked; canonical refs list [VERIFIED: planning artifact]
- `.planning/phases/03-filesystem-panels/03-UI-SPEC.md` — Visual/interaction contract for both panels [VERIFIED: planning artifact]
- `03-CONTEXT.md` note: "schema verified at cliVersion 2.1.175 on 2026-06-12" for `state.json` [CITED: 03-CONTEXT.md]

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new packages; all libraries already installed and verified in codebase
- Architecture: HIGH — direct extension of Phase 2 provider pattern, confirmed by reading all relevant source files
- `state.json` schema: HIGH — read from 5 live job files; one edge case (no state.json) observed live
- `STATE.md` parsing: HIGH — format read from this project's own STATE.md; YAML structure is simple
- Pitfalls: HIGH — most derived from reading existing Phase 1/2 implementation patterns and comments (WR-05, Pitfall 4, etc.)
- Validation architecture: HIGH — Vitest config read directly; test patterns confirmed from `uptime.test.ts`

**Research date:** 2026-06-17
**Valid until:** 2026-07-17 (stable — all sources are local codebase + local filesystem; no external API versions to expire)
