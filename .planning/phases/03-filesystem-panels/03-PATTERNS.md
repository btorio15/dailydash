# Phase 3: Filesystem Panels - Pattern Map

**Mapped:** 2026-06-17
**Files analyzed:** 10 new/modified files
**Analogs found:** 10 / 10

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `server/providers/agents.ts` | provider | request-response (filesystem I/O) | `server/providers/uptime.ts` | exact |
| `server/providers/notes.ts` | provider | request-response (filesystem I/O) | `server/providers/uptime.ts` | exact |
| `server/routes/agents.ts` | route | request-response | `server/routes/uptime.ts` | exact |
| `server/routes/notes.ts` | route | request-response | `server/routes/uptime.ts` | exact |
| `server/app.ts` (modify) | config/wiring | — | `server/app.ts` | self |
| `client/src/lib/api.ts` (modify) | hook/client | request-response | `client/src/lib/api.ts` `useUptime` | self-extend |
| `client/src/components/panels/AgentsPanel.tsx` | component | request-response | `client/src/components/panels/UptimePanel.tsx` | exact |
| `client/src/components/panels/ProjectNotesPanel.tsx` | component | request-response | `client/src/components/panels/UptimePanel.tsx` | exact |
| `client/src/components/layout/DashboardGrid.tsx` (modify) | layout | — | `client/src/components/layout/DashboardGrid.tsx` | self-extend |
| `server/providers/agents.test.ts` | test | — | `server/providers/uptime.test.ts` | exact |
| `server/providers/notes.test.ts` | test | — | `server/providers/uptime.test.ts` | exact |
| `client/src/components/panels/AgentsPanel.test.tsx` | test | — | `client/src/components/panels/UptimePanel.test.tsx` | exact |
| `client/src/components/panels/ProjectNotesPanel.test.tsx` | test | — | `client/src/components/panels/UptimePanel.test.tsx` | exact |

---

## Pattern Assignments

### `server/providers/agents.ts` (provider, filesystem I/O)

**Analog:** `server/providers/uptime.ts`

**Imports pattern** (lines 1-3 of uptime.ts):
```typescript
import type { PanelProvider } from './types.js'
// For agents.ts, add:
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { z } from 'zod'
import type { PanelProvider } from './types.js'
```

**Public types pattern** (lines 6-31 of uptime.ts — data shape exported for route + client):
```typescript
// In agents.ts — same pattern, different fields:
export interface AgentJob {
  id: string
  state: DisplayState         // 'running' | 'blocked' | 'done' | 'stopped' | 'failed' | 'unreadable'
  name: string | null
  intent: string | null
  createdAt: string | null    // ISO 8601
  updatedAt: string | null    // ISO 8601
  pinned: boolean
}

export interface AgentsData {
  jobs: AgentJob[]
  configured: true            // always true — no API key required for filesystem
}
```

**Status mapping pattern** (lines 58-65 of uptime.ts — `toDisplayStatus` function):
```typescript
// uptime.ts maps numeric → string status:
function toDisplayStatus(apiStatus: number): 'up' | 'down' | 'paused' | 'unknown' {
  if (apiStatus === 2) return 'up'
  if (apiStatus === 8 || apiStatus === 9) return 'down'
  if (apiStatus === 0) return 'paused'
  return 'unknown'
}

// agents.ts equivalent — map string state.json value → DisplayState:
function mapState(raw: string | undefined): DisplayState {
  switch (raw) {
    case 'running': return 'running'
    case 'blocked': return 'blocked'
    case 'done':    return 'done'
    case 'stopped': return 'stopped'
    case 'failed':  return 'failed'
    default:        return 'unreadable'  // unknown state string → unreadable
  }
}
```

**Provider class skeleton** (lines 174-293 of uptime.ts — `class UptimeProvider implements PanelProvider<UptimeData>`):
```typescript
// Mirror this class structure exactly:
export class AgentsProvider implements PanelProvider<AgentsData> {
  readonly id = 'agents'
  lastFetchedAt: Date | null = null

  // No cache fields — D-12: getOrFetch(0) always calls fetch()
  // (uptime.ts has cachedRawMonitors/cachedSortedMonitors; agents.ts omits these)

  async fetch(): Promise<AgentsData> {
    // 1. Read pins.json (graceful degrade if missing/malformed)
    // 2. readdirSync(JOBS_DIR, { withFileTypes: true }).filter(d => d.isDirectory())
    //    → Pitfall 7: must filter to directories only (excludes pins.json)
    // 3. Per-job try/catch loop: existsSync + JSON.parse + Zod.safeParse
    //    → Pitfall 1: never throw inside the loop; push 'unreadable' and continue
    // 4. Set this.lastFetchedAt = new Date() on success
    // 5. Return { jobs, configured: true }
  }

  // D-12: no cache — filesystem reads are cheap, no rate limit
  async getOrFetch(_maxAgeMs: number): Promise<AgentsData> {
    return this.fetch()
  }
}

// A4: Singleton export — never re-instantiate per request
export const agentsProvider = new AgentsProvider()
```

**Zod schema pattern** (from 03-RESEARCH.md Pattern 1):
```typescript
// Zod schema for state.json — only the fields the panel needs.
// .passthrough() tolerates unknown extra keys (Python daemon adds new fields freely).
// All fields optional — partial/truncated files → 'unreadable', not crash.
const JobStateSchema = z.object({
  state: z.string().optional(),
  name: z.string().optional(),         // Pitfall 2: name can be null (Python None → JSON null)
  intent: z.string().optional(),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
  firstTerminalAt: z.string().datetime().optional(),
  daemonShort: z.string().optional(),
}).passthrough()
```

**Per-item degrade pattern** (WR-05 from `server/config/loader.ts` lines 27-44, extended for directory scan):
```typescript
// From loader.ts readJsonFile — the model for tolerant per-item reads:
let parsed: unknown
try {
  parsed = JSON.parse(readFileSync(filePath, 'utf-8'))
} catch {
  return defaults  // degrade, don't throw
}

// In agents.ts loop — same pattern + Zod.safeParse:
for (const id of entries) {
  const statePath = join(JOBS_DIR, id, 'state.json')
  // Path traversal guard (Pitfall 6):
  if (!resolve(statePath).startsWith(JOBS_DIR + '/')) continue

  if (!existsSync(statePath)) {
    // AG-03: no state.json — job still initializing (live case: feb954c3/)
    jobs.push({ id, state: 'unreadable', name: null, intent: null,
                createdAt: null, updatedAt: null, pinned: pinnedIds.includes(id) })
    continue
  }

  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(statePath, 'utf-8'))
  } catch {
    jobs.push({ id, state: 'unreadable', /* ... */ })
    continue
  }

  const parsed = JobStateSchema.safeParse(raw)
  if (!parsed.success) {
    jobs.push({ id, state: 'unreadable', /* ... */ })
    continue
  }
  // ... map to AgentJob and push
}
```

**Singleton export pattern** (line 293 of uptime.ts):
```typescript
// uptime.ts:
export const uptimeProvider = new UptimeProvider()

// agents.ts mirrors:
export const agentsProvider = new AgentsProvider()
```

---

### `server/providers/notes.ts` (provider, filesystem I/O)

**Analog:** `server/providers/uptime.ts`

**Imports pattern**:
```typescript
import { readFileSync, existsSync } from 'node:fs'
import { join, basename } from 'node:path'
import { z } from 'zod'
import type { PanelProvider } from './types.js'
import { loadConfig } from '../config/loader.js'
```

**Public types pattern** (lines 6-31 of uptime.ts):
```typescript
export interface NoteProject {
  projectDir: string
  name: string              // last path segment of projectDir (basename)
  status: string | null     // from STATE.md frontmatter 'status'
  phase: number | null      // completed_phases + 1
  milestone_name: string | null  // null or sentinel "milestone" → not displayed
  last_activity: string | null   // ISO-extended "YYYY-MM-DDT12:00:00.000Z"
  todos: string[]           // first 3 unchecked items (may be empty → "No TODOs")
  stateAvailable: boolean   // false → D-10 graceful degrade "No status"
  todosAvailable: boolean   // false → D-10 graceful degrade "No TODOs"
}

export interface NotesData {
  projects: NoteProject[]
}
```

**Provider class skeleton** (mirror uptime.ts class structure):
```typescript
export class NotesProvider implements PanelProvider<NotesData> {
  readonly id = 'notes'
  lastFetchedAt: Date | null = null

  async fetch(): Promise<NotesData> {
    const config = loadConfig()
    const projects: NoteProject[] = []

    for (const projectDir of config.projectDirs) {
      // Per-project degrade: never let one project crash the whole provider
      try {
        projects.push(readProject(projectDir))
      } catch {
        projects.push(degradedProject(projectDir))
      }
    }

    this.lastFetchedAt = new Date()
    return { projects }
  }

  // D-12: no cache
  async getOrFetch(_maxAgeMs: number): Promise<NotesData> {
    return this.fetch()
  }
}

export const notesProvider = new NotesProvider()
```

**STATE.md parser pattern** (03-RESEARCH.md Pattern 2):
```typescript
// Hand-rolled frontmatter extractor — no gray-matter dependency.
// Regex-based: only extracts the 4 fields the panel needs.
// Tolerant of format drift — unknown keys are silently ignored.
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

  // current phase = completed_phases + 1
  const phaseMatch = frontmatter.match(/completed_phases:\s*(\d+)/)
  if (phaseMatch) result.phase = parseInt(phaseMatch[1], 10) + 1

  return result
}
```

**TODO extractor pattern** (03-RESEARCH.md Pattern 3):
```typescript
// Regex scan for "- [ ] text" lines. D-08 lookup order: TODO.md → .planning/TODO.md
function extractUncheckedTodos(content: string, limit = 3): string[] {
  const todos: string[] = []
  for (const line of content.split('\n')) {
    const m = line.match(/^\s*-\s+\[\s\]\s+(.+)$/)
    if (m) {
      todos.push(m[1].trim())
      if (todos.length >= limit) break
    }
  }
  return todos
}

function readTodos(projectDir: string, limit = 3): string[] {
  for (const rel of ['TODO.md', '.planning/TODO.md']) {
    const p = join(projectDir, rel)
    if (existsSync(p)) {
      try { return extractUncheckedTodos(readFileSync(p, 'utf-8'), limit) }
      catch { /* treat as missing */ }
    }
  }
  return []  // D-10: empty → "No TODOs" in UI
}
```

---

### `server/routes/agents.ts` (route, request-response)

**Analog:** `server/routes/uptime.ts` (all 33 lines)

**Full pattern** (lines 1-33 of uptime.ts — exact mirror):
```typescript
// uptime.ts:
import { Hono } from 'hono'
import type { PanelResponse } from '../providers/types.js'
import type { UptimeData } from '../providers/uptime.js'
import { uptimeProvider } from '../providers/uptime.js'

export const uptimeRoute = new Hono()

uptimeRoute.get('/uptime', async (c) => {
  const response: PanelResponse<UptimeData> = {
    data: null,
    lastFetchedAt: null,
    error: null,
  }
  try {
    const data = await uptimeProvider.getOrFetch(60_000, lastOpenedAt)
    response.data = data
    response.lastFetchedAt = uptimeProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }
  return c.json(response)
})

// agents.ts — mirror exactly, replacing uptime-specific parts:
import { Hono } from 'hono'
import type { PanelResponse } from '../providers/types.js'
import type { AgentsData } from '../providers/agents.js'
import { agentsProvider } from '../providers/agents.js'

export const agentsRoute = new Hono()

agentsRoute.get('/agents', async (c) => {
  const response: PanelResponse<AgentsData> = { data: null, lastFetchedAt: null, error: null }
  try {
    const data = await agentsProvider.getOrFetch(0)   // D-12: maxAgeMs=0 → always fresh
    response.data = data
    response.lastFetchedAt = agentsProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }
  return c.json(response)
})
```

**Key difference from uptime.ts:** No `lastOpenedAt` query parameter. No input validation block at the top. `getOrFetch(0)` instead of `getOrFetch(60_000, lastOpenedAt)`.

---

### `server/routes/notes.ts` (route, request-response)

**Analog:** `server/routes/uptime.ts`

Identical structure to `agents.ts` above, with `notesProvider`/`NotesData`/`/notes` substituted. No query params, `getOrFetch(0)`.

---

### `server/app.ts` (modify — route registration)

**Analog:** `server/app.ts` (self — existing pattern, lines 1-17)

**Registration pattern** (lines 12-15 of app.ts):
```typescript
// Existing:
app.route('/api', loadRoute)
app.route('/api', statusRoute)
app.route('/api', uptimeRoute)

// Add after uptimeRoute:
import { agentsRoute } from './routes/agents.js'
import { notesRoute } from './routes/notes.js'

app.route('/api', agentsRoute)
app.route('/api', notesRoute)
```

---

### `client/src/lib/api.ts` (modify — add hooks)

**Analog:** `client/src/lib/api.ts` `useUptime` hook (lines 125-134)

**Client type mirrors** (lines 59-97 of api.ts — same pattern, one block per panel):
```typescript
// For each new panel, add the same 3-part block:
// 1. Data interfaces (mirror server shape)
// 2. PanelResponse envelope interface
// 3. fetch function + useQuery hook

// Example — useUptime hook (lines 125-134):
export function useUptime() {
  const lastOpenedAt = useUIStore((s) => s.lastOpenedAt)
  return useQuery({
    queryKey: ['uptime', lastOpenedAt],
    queryFn: () => fetchUptime(lastOpenedAt),
    refetchInterval: 60_000,
    staleTime: 55_000,
  })
}

// Agents hook — mirror with no lastOpenedAt (simpler queryFn):
export interface AgentJob { /* mirror server/providers/agents.ts AgentJob */ }
export interface AgentsData { jobs: AgentJob[]; configured: true }
export interface AgentsPanelResponse { data: AgentsData | null; lastFetchedAt: string | null; error: string | null }

export async function fetchAgents(): Promise<AgentsPanelResponse> {
  const res = await fetch('/api/agents')
  if (!res.ok) throw new Error(`Agents fetch failed: ${res.status}`)
  return res.json() as Promise<AgentsPanelResponse>
}

export function useAgents() {
  return useQuery({
    queryKey: ['agents'],
    queryFn: fetchAgents,
    refetchInterval: 60_000,
    staleTime: 55_000,
  })
}

// Notes hook — same structure, different types:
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

---

### `client/src/components/panels/AgentsPanel.tsx` (component, request-response)

**Analog:** `client/src/components/panels/UptimePanel.tsx` (all 449 lines)

**File-level structure to copy** (full UptimePanel.tsx structure):
```typescript
// 1. Imports block (lines 16-26 of UptimePanel.tsx):
import { Activity, AlertCircle, Settings2 } from 'lucide-react'
import { useUptime } from '@/lib/api'
// AgentsPanel version:
import { Bot, AlertCircle, AlertTriangle } from 'lucide-react'
import { useAgents } from '@/lib/api'
import type { AgentJob } from '@/lib/api'
import { formatDuration, formatLastUpdated } from '@/lib/format'
import { PanelShell } from './PanelShell'
import { AgentsSkeleton } from './PanelSkeletons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
```

**Caption dot computation pattern** (lines 31-37 of UptimePanel.tsx — `computeOverallStatus`):
```typescript
// uptime.ts equivalent for agents (UI-SPEC caption dot logic):
type StatusToken = 'up' | 'down' | 'paused' | 'unknown'

function computeAgentStatus(jobs: AgentJob[]): StatusToken {
  if (jobs.length === 0) return 'unknown'
  if (jobs.some((j) => j.state === 'failed')) return 'down'
  if (jobs.some((j) => j.state === 'blocked')) return 'paused'
  if (jobs.some((j) => j.state === 'running')) return 'up'
  if (jobs.every((j) => j.state === 'done')) return 'up'
  return 'unknown'
}
```

**Row sub-component pattern** (lines 41-119 of UptimePanel.tsx — `MonitorRow`):
```typescript
// uptime.ts MonitorRow anatomy (the model):
function MonitorRow({ monitor }: { monitor: UptimeMonitor }) {
  return (
    <li
      aria-label={`${friendly_name}, status: ${status}`}
      style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)',
               height: '28px', opacity: isPaused ? 0.55 : 1, /* ... */ }}
    >
      {/* 8px status dot */}
      <span aria-hidden="true" style={{ width: '8px', height: '8px',
        borderRadius: 'var(--radius-full)',
        background: `var(--status-${status})` }} />
      {/* name — truncates */}
      <span style={{ flex: '1 1 0', fontSize: 'var(--text-body)',
        overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
        {friendly_name}
      </span>
      {/* status badge */}
      <Badge aria-hidden="true" style={{
        fontSize: 'var(--text-label)', fontWeight: 400,
        padding: 'var(--space-1) var(--space-2)',
        background: `color-mix(in oklch, var(--status-${status}) 20%, transparent)`,
        color: `var(--status-${status})`,
        border: `1px solid color-mix(in oklch, var(--status-${status}) 30%, transparent)`,
      }}>
        {badgeText[status]}
      </Badge>
    </li>
  )
}

// AgentsPanel JobRow — same DOM structure, additional elements:
// - 'unreadable' state replaces dot with <AlertTriangle 12px>
// - intent snippet line below name (--text-label, --muted-foreground, truncated)
// - elapsed time for running jobs (to the right of badge)
// - opacity: 0.7 for done/stopped rows (UI-SPEC done/stopped dimming)
// - badge tokens use var(--primary), var(--status-*) per UI-SPEC table
```

**ErrorBlock pattern** (lines 178-219 of UptimePanel.tsx — `ErrorBlock`):
```typescript
// Copy this exactly — only change the panel name string:
function ErrorBlock({ onRetry }: { onRetry: () => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
                  justifyContent: 'center', gap: 'var(--space-2)', textAlign: 'center',
                  height: '100%' }}>
      <AlertCircle style={{ width: '16px', height: '16px',
        color: 'var(--status-down)', flexShrink: 0 }} aria-hidden="true" />
      <p style={{ fontSize: 'var(--text-body)', fontWeight: 400,
                  color: 'var(--foreground)', margin: 0 }}>
        Could not load AGENTS   {/* locked copy per UI-SPEC */}
      </p>
      <p style={{ fontSize: 'var(--text-label)', color: 'var(--muted-foreground)', margin: 0 }}>
        Check the backend is running, then retry.
      </p>
      <Button variant="outline" size="sm" onClick={onRetry}>Retry Connection</Button>
    </div>
  )
}
```

**EmptyBlock pattern** (lines 270-309 of UptimePanel.tsx):
```typescript
// Copy structure, replace icon and copy:
function EmptyBlock() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
                  justifyContent: 'center', gap: 'var(--space-2)', textAlign: 'center',
                  height: '100%' }}>
      <Bot style={{ width: '16px', height: '16px',
        color: 'var(--muted-foreground)', flexShrink: 0 }} aria-hidden="true" />
      <p style={{ fontSize: 'var(--text-body)', fontWeight: 400,
                  color: 'var(--foreground)', margin: 0 }}>
        No active jobs
      </p>
      <p style={{ fontSize: 'var(--text-label)', color: 'var(--muted-foreground)',
                  margin: 0, maxWidth: '200px' }}>
        Jobs from ~/.claude/jobs/ will appear here.
      </p>
    </div>
  )
}
```

**Main component pattern** (lines 312-445 of UptimePanel.tsx — `export function UptimePanel()`):
```typescript
// States-as-props pattern (D-09 / Pitfall 4 — never conditionally unmount PanelShell):
export function AgentsPanel() {
  const { data: resp, isLoading, isFetching, isError, refetch } = useAgents()

  const jobs = resp?.data?.jobs ?? []
  const overallStatus = computeAgentStatus(jobs)
  const lastFetchedAt = resp?.lastFetchedAt ?? null

  // WR-02 pattern: base hasData on real populated flag
  const hasData = !isLoading && resp?.data != null && jobs.length > 0
  const contentOpacity = isFetching && hasData ? 0.6 : 1

  return (
    <PanelShell
      name="AGENTS"
      Icon={Bot}
      refreshLabel="Refresh AGENTS"
      isLoading={isLoading}
      isFetching={isFetching}
      onRefresh={() => refetch()}
      lastFetchedAt={lastFetchedAt}
      statusDot={overallStatus}
    >
      {/* State 1: Loading */}
      {isLoading ? (
        <AgentsSkeleton />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%',
                      transition: 'opacity 150ms ease-out', opacity: contentOpacity }}>
          {/* State 3: Error */}
          {(isError || resp?.error) ? (
            <ErrorBlock onRetry={() => refetch()} />
          ) : /* State 4: Empty */ jobs.length === 0 ? (
            <EmptyBlock />
          ) : (
            /* State 5: Populated */
            <>
              {/* SectionLabel "JOBS" */}
              {/* ScrollArea wrapping ul[role="list"] of JobRow */}
            </>
          )}
        </div>
      )}
    </PanelShell>
  )
}
```

**SectionLabel sub-component** (lines 155-174 of UptimePanel.tsx — copy verbatim):
```typescript
function SectionLabel({ text }: { text: string }) {
  return (
    <p aria-hidden={false} style={{
      fontSize: 'var(--text-label)', fontWeight: 400,
      color: 'var(--muted-foreground)', letterSpacing: '0.06em',
      textTransform: 'uppercase', lineHeight: '20px',
      margin: 0, marginBottom: 'var(--space-1)', flexShrink: 0,
    }}>
      {text}
    </p>
  )
}
```

---

### `client/src/components/panels/ProjectNotesPanel.tsx` (component, request-response)

**Analog:** `client/src/components/panels/UptimePanel.tsx`

Same overall structure as `AgentsPanel.tsx`. Key differences:

**Imports**:
```typescript
import { FolderOpen, AlertCircle } from 'lucide-react'
import { useNotes } from '@/lib/api'
import type { NoteProject } from '@/lib/api'
import { formatLastUpdated } from '@/lib/format'
import { PanelShell } from './PanelShell'
import { NotesSkeleton } from './PanelSkeletons'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
```

**Empty state copy** (panels without uptime health semantics — caption dot always `unknown`):
```typescript
// "No projects configured" empty block:
<FolderOpen style={{ width: '16px', height: '16px', color: 'var(--muted-foreground)' }} />
<p style={{ fontSize: 'var(--text-body)' }}>No projects configured</p>
<p style={{ fontSize: 'var(--text-label)', color: 'var(--muted-foreground)' }}>
  Add project paths to
</p>
<code style={{ fontFamily: 'ui-monospace, monospace', fontSize: 'var(--text-label)',
               color: 'var(--muted-foreground)' }}>
  ~/.config/dailydash/config.json
</code>
```

**Project block sub-component** (UI-SPEC § Project Block Anatomy):
```typescript
// One block per project — compact block: name + status line + TODO lines.
// Analogous to MonitorRow in UptimePanel but vertical layout:
function ProjectBlock({ project }: { project: NoteProject }) {
  const statusLine = buildStatusLine(project)   // "Phase N · status · Xd ago"
  return (
    <div role="listitem" aria-label={`${project.name} project`}
         style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)',
                  transition: 'background 120ms ease-out', borderRadius: 'var(--radius-sm)' }}>
      {/* Project name — weight 600, truncated */}
      <span style={{ fontSize: 'var(--text-body)', fontWeight: 600,
                     color: 'var(--foreground)', overflow: 'hidden',
                     whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
        {project.name}
      </span>
      {/* Status line — --text-label, --muted-foreground */}
      <span style={{ fontSize: 'var(--text-label)', color: 'var(--muted-foreground)',
                     overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
        {project.stateAvailable ? statusLine : 'No status'}
      </span>
      {/* TODO items or "No TODOs" */}
      {project.todosAvailable && project.todos.length > 0 ? (
        <ul role="list" style={{ listStyle: 'none', padding: 0, margin: 0,
                                  display: 'flex', flexDirection: 'column',
                                  gap: 'var(--space-1)', marginTop: 'var(--space-1)' }}>
          {project.todos.map((todo, i) => (
            <li key={i} style={{ fontSize: 'var(--text-label)', color: 'var(--foreground)',
                                  overflow: 'hidden', whiteSpace: 'nowrap',
                                  textOverflow: 'ellipsis' }}>
              – {todo}
            </li>
          ))}
        </ul>
      ) : (
        <span style={{ fontSize: 'var(--text-label)', color: 'var(--muted-foreground)' }}>
          No TODOs
        </span>
      )}
    </div>
  )
}
```

**Separator between project blocks** (lines 401-407 of UptimePanel.tsx — Separator usage):
```typescript
// From UptimePanel.tsx — the Separator between DIGEST and MONITORS sections:
<Separator style={{ background: 'var(--border)', flexShrink: 0, margin: 'var(--space-2) 0' }} />

// ProjectNotesPanel uses a Separator between each project block (not after the last one).
// Render with Array.map using index to skip separator after last item.
```

**Caption dot — always unknown** (no health semantics for notes):
```typescript
// statusDot is always 'unknown' for ProjectNotesPanel — these panels have no
// health/uptime semantics. The caption dot uses --status-unknown (muted).
// Contrast: AgentsPanel derives statusDot from job states.
statusDot="unknown"
```

---

### `client/src/components/layout/DashboardGrid.tsx` (modify)

**Analog:** `client/src/components/layout/DashboardGrid.tsx` lines 98-101 (existing UptimePanel branch)

**Panel slot wiring pattern** (lines 98-113 of DashboardGrid.tsx):
```typescript
// Existing uptime branch (lines 98-101):
{panel.id === 'uptime' ? (
  <UptimePanel />
) : (
  <PanelShell name={panel.label} Icon={Icon} isLoading={isLoading}>
    {SkeletonComponent ? <SkeletonComponent /> : null}
  </PanelShell>
)}

// Phase 3 extension — chain the same pattern:
{panel.id === 'uptime' ? (
  <UptimePanel />
) : panel.id === 'agents' ? (
  <AgentsPanel />
) : panel.id === 'notes' ? (
  <ProjectNotesPanel />
) : (
  <PanelShell name={panel.label} Icon={Icon} isLoading={isLoading}>
    {SkeletonComponent ? <SkeletonComponent /> : null}
  </PanelShell>
)}
```

**Import additions** (lines 25 of DashboardGrid.tsx — after existing UptimePanel import):
```typescript
import { UptimePanel } from '@/components/panels/UptimePanel'
// Add:
import { AgentsPanel } from '@/components/panels/AgentsPanel'
import { ProjectNotesPanel } from '@/components/panels/ProjectNotesPanel'
```

---

### `server/providers/agents.test.ts` (test)

**Analog:** `server/providers/uptime.test.ts` (all 672 lines)

**Test harness pattern** (lines 28-43 of uptime.test.ts — before/afterEach):
```typescript
// uptime.test.ts harness:
let tempDir: string

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-uptime-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempDir
  vi.resetModules()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  delete process.env.DAILYDASH_CONFIG_DIR
  rmSync(tempDir, { recursive: true, force: true })
  vi.resetModules()
})

// agents.test.ts extends this with a second temp dir for JOBS_DIR:
// process.env.DAILYDASH_JOBS_DIR = tempJobsDir  (needs env override in AgentsProvider)
// Create job fixtures under tempJobsDir/<id>/state.json for each test case.
```

**Dynamic import pattern** (lines 68 of uptime.test.ts — must import AFTER env is set):
```typescript
// uptime.test.ts:
const { uptimeProvider } = await import('./uptime.js')

// agents.test.ts:
const { agentsProvider } = await import('./agents.js')
```

**File fixture pattern** (lines 50-55 of uptime.test.ts — writeFileSync for test data):
```typescript
// uptime.test.ts writes secrets.json:
writeFileSync(join(tempDir, 'secrets.json'), JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }))

// agents.test.ts writes job state.json fixtures:
import { mkdirSync } from 'node:fs'

function writeJobState(jobsDir: string, id: string, state: object) {
  const jobDir = join(jobsDir, id)
  mkdirSync(jobDir, { recursive: true })
  writeFileSync(join(jobDir, 'state.json'), JSON.stringify(state), 'utf-8')
}

// For AG-03 malformed test:
writeFileSync(join(jobsDir, 'bad-job', 'state.json'), 'NOT_JSON', 'utf-8')

// For AG-03 missing state.json test:
mkdirSync(join(jobsDir, 'no-state-job'), { recursive: true })
// (no state.json written — mimics feb954c3/ real case)
```

**Test describe blocks to mirror** (uptime.test.ts structure):
```
describe('AG-01 — status mapping') → test each state value
describe('AG-01 — sort order') → pinned → running → blocked → failed → done/stopped
describe('AG-01 — 24h recency filter') → terminal jobs > 24h hidden
describe('AG-02 — pinned jobs') → appear first regardless of state/age
describe('AG-02 — running jobs include createdAt')
describe('AG-03 — malformed state.json') → unreadable record, others unaffected
describe('AG-03 — missing state.json') → unreadable record (feb954c3 case)
describe('AG-03 — Zod validation failure') → unreadable record
describe('AG-03 — empty jobs dir') → empty jobs array, no throw
```

---

### `server/providers/notes.test.ts` (test)

**Analog:** `server/providers/uptime.test.ts`

Same harness as agents.test.ts (DAILYDASH_CONFIG_DIR env override). Uses `loadConfig()` which reads from the temp config dir. Write `config.json` with `projectDirs` pointing to a temp fixture project directory.

```typescript
// notes.test.ts fixture pattern:
function writeFixtureProject(baseDir: string, projectName: string, opts: {
  stateContent?: string
  todoContent?: string
}) {
  const projectDir = join(baseDir, projectName)
  mkdirSync(join(projectDir, '.planning'), { recursive: true })
  if (opts.stateContent) {
    writeFileSync(join(projectDir, '.planning', 'STATE.md'), opts.stateContent)
  }
  if (opts.todoContent) {
    writeFileSync(join(projectDir, 'TODO.md'), opts.todoContent)
  }
  return projectDir
}

// Sample STATE.md content for tests:
const SAMPLE_STATE_MD = `---
status: executing
milestone_name: milestone
last_activity: 2026-06-17
progress:
  completed_phases: 2
---`
```

---

### `client/src/components/panels/AgentsPanel.test.tsx` (test)

**Analog:** `client/src/components/panels/UptimePanel.test.tsx` (all 216 lines)

**Mock pattern** (lines 16-23 of UptimePanel.test.tsx — copy verbatim, change hook name):
```typescript
// UptimePanel.test.tsx:
vi.mock('@/lib/api', () => ({ useUptime: vi.fn() }))
import { useUptime } from '@/lib/api'
const mockUseUptime = useUptime as ReturnType<typeof vi.fn>

// AgentsPanel.test.tsx:
vi.mock('@/lib/api', () => ({ useAgents: vi.fn() }))
import { useAgents } from '@/lib/api'
const mockUseAgents = useAgents as ReturnType<typeof vi.fn>
```

**beforeEach pattern** (lines 27-31 of UptimePanel.test.tsx — copy verbatim):
```typescript
let refetchSpy: ReturnType<typeof vi.fn>
beforeEach(() => {
  refetchSpy = vi.fn()
  vi.clearAllMocks()
})
```

**Mock return builder** (lines 33-47 of UptimePanel.test.tsx — `makePopulatedResponse`):
```typescript
// UptimePanel.test.tsx makePopulatedResponse shape:
function makePopulatedResponse(monitors = [...]) {
  return { data: { monitors, digest: [], lastOpenedAt: null, configured: true },
           lastFetchedAt: new Date().toISOString(), error: null }
}

// AgentsPanel.test.tsx equivalent:
function makePopulatedResponse(jobs: AgentJob[] = [
  { id: 'abc123', state: 'running', name: 'my-project', intent: '/gsd', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), pinned: false }
]) {
  return { data: { jobs, configured: true },
           lastFetchedAt: new Date().toISOString(), error: null }
}
```

**Test cases to implement** (mirror UptimePanel.test.tsx describe blocks):
```
describe('UX-01 — panel states') →
  it('renders skeleton when isLoading is true')
  it('renders error block when isError is true')  → checks "Could not load AGENTS"
  it('renders error block when resp.error is set')
  it('renders empty state when jobs array is empty') → checks "No active jobs"
  it('renders job rows in populated state')         → checks job name + "RUNNING" badge
  it('renders UNREADABLE badge for unreadable jobs')  → AG-03

describe('UX-03 — manual refresh') →
  it('calls refetch() when refresh button is clicked') → checks "Refresh AGENTS" button
```

---

### `client/src/components/panels/ProjectNotesPanel.test.tsx` (test)

**Analog:** `client/src/components/panels/UptimePanel.test.tsx`

Same pattern as AgentsPanel.test.tsx above with `useNotes` mock and `NoteProject` fixture data.

```
describe('UX-01 — panel states') →
  it('renders skeleton when isLoading is true')
  it('renders error block when isError is true')  → checks "Could not load NOTES"
  it('renders empty state when projects empty')   → checks "No projects configured"
  it('renders project block in populated state')  → checks project name + status line
  it('renders "No status" for missing STATE.md')  → stateAvailable: false
  it('renders "No TODOs" for missing TODO.md')    → todosAvailable: false, todos: []
  it('renders first 3 unchecked TODOs')

describe('UX-03 — manual refresh') →
  it('calls refetch() when refresh button is clicked') → checks "Refresh NOTES" button
```

---

## Shared Patterns

### PanelProvider Contract
**Source:** `server/providers/types.ts` (all 37 lines)
**Apply to:** `server/providers/agents.ts`, `server/providers/notes.ts`
```typescript
export interface PanelProvider<TData> {
  readonly id: string
  fetch(): Promise<TData>
  getOrFetch(maxAgeMs: number): Promise<TData>
  lastFetchedAt: Date | null
}

export interface PanelResponse<TData> {
  data: TData | null
  lastFetchedAt: string | null  // ISO 8601
  error: string | null
}
```

### PanelShell States-as-Props (No Conditional Unmount)
**Source:** `client/src/components/panels/UptimePanel.tsx` lines 329-444 (main component)
**Apply to:** `AgentsPanel.tsx`, `ProjectNotesPanel.tsx`

Critical: PanelShell is NEVER inside a conditional. The skeleton vs live data switch is always inside `<PanelShell>`. `isLoading` drives children, not `PanelShell` existence. Pitfall 5 from RESEARCH.md: `panel.id === 'agents' ? (isLoading ? null : <AgentsPanel />) : ...` is wrong — AgentsPanel itself holds the PanelShell and renders skeleton inside it.

### Error Handling (Route Level)
**Source:** `server/routes/uptime.ts` lines 14-32
**Apply to:** `server/routes/agents.ts`, `server/routes/notes.ts`
```typescript
// PanelResponse envelope — initialized to null/null/null, populated in try/catch:
const response: PanelResponse<T> = { data: null, lastFetchedAt: null, error: null }
try {
  const data = await provider.getOrFetch(0)
  response.data = data
  response.lastFetchedAt = provider.lastFetchedAt?.toISOString() ?? null
} catch (err) {
  response.error = err instanceof Error ? err.message : 'Unknown error'
}
return c.json(response)
```

### Tolerant File Read (WR-05)
**Source:** `server/config/loader.ts` lines 27-44 (`readJsonFile`)
**Apply to:** All filesystem reads in `server/providers/agents.ts`, `server/providers/notes.ts`
```typescript
// The pattern — existsSync guard + try/catch around JSON.parse:
if (!existsSync(filePath)) return defaults
let parsed: unknown
try {
  parsed = JSON.parse(readFileSync(filePath, 'utf-8'))
} catch {
  return defaults   // degrade, don't throw
}
return parsed as T
```

### CSS Variable Styling (No Hard-Coded Hex)
**Source:** `client/src/components/panels/UptimePanel.tsx` throughout (all style props)
**Apply to:** `AgentsPanel.tsx`, `ProjectNotesPanel.tsx`

All style values use CSS custom properties: `var(--text-body)`, `var(--text-label)`, `var(--space-1)`, `var(--space-2)`, `var(--foreground)`, `var(--muted-foreground)`, `var(--primary)`, `var(--status-up/down/paused/unknown)`, `var(--border)`, `var(--radius-sm)`, `var(--radius-full)`.

Badge pattern:
```typescript
background: `color-mix(in oklch, var(--<token>) 20%, transparent)`
color: `var(--<token>)`
border: `1px solid color-mix(in oklch, var(--<token>) 30%, transparent)`
```

### Singleton Provider Export
**Source:** `server/providers/uptime.ts` line 293
**Apply to:** `server/providers/agents.ts`, `server/providers/notes.ts`
```typescript
// Never re-instantiate per request — cache/state lives on the singleton.
export const agentsProvider = new AgentsProvider()
export const notesProvider = new NotesProvider()
```

### Config Dir Env Override for Testing
**Source:** `server/config/loader.ts` line 17 + `server/providers/uptime.test.ts` lines 31-43
**Apply to:** `server/providers/agents.test.ts`, `server/providers/notes.test.ts`
```typescript
// loader.ts:
function getConfigDir(): string {
  return process.env.DAILYDASH_CONFIG_DIR ?? join(homedir(), '.config', 'dailydash')
}

// agents.ts needs a parallel override for JOBS_DIR:
const JOBS_DIR = process.env.DAILYDASH_JOBS_DIR ?? join(homedir(), '.claude', 'jobs')
// This env var is set in beforeEach of agents.test.ts and deleted in afterEach.
```

### TanStack Query Polling Hook
**Source:** `client/src/lib/api.ts` lines 125-134 (`useUptime`)
**Apply to:** `useAgents`, `useNotes` hooks in `client/src/lib/api.ts`
```typescript
// Pattern: refetchInterval: 60_000, staleTime: 55_000
// No staleTime longer than refetchInterval — prevents query from treating
// 60s-old data as fresh and skipping the refetch.
return useQuery({
  queryKey: ['agents'],    // stable key — no dynamic params needed (unlike uptime)
  queryFn: fetchAgents,
  refetchInterval: 60_000,
  staleTime: 55_000,
})
```

---

## No Analog Found

All files in this phase have strong analogs. No files require falling back to RESEARCH.md patterns exclusively — RESEARCH.md patterns are already derived from the existing codebase.

| File | Notes |
|------|-------|
| (none) | All Phase 3 files directly extend or mirror Phase 1/2 analogs |

---

## Metadata

**Analog search scope:** `server/providers/`, `server/routes/`, `server/config/`, `client/src/lib/`, `client/src/components/panels/`, `client/src/components/layout/`
**Files read:** 13 source files + 3 planning artifacts
**Pattern extraction date:** 2026-06-17
