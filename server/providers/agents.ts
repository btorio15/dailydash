import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { homedir } from 'node:os'
import { z } from 'zod'
import type { PanelProvider } from './types.js'

// ─── Public types (consumed by route + client hook shape) ────────────────────

export type DisplayState = 'running' | 'blocked' | 'done' | 'stopped' | 'failed' | 'unreadable'

export interface AgentJob {
  id: string
  state: DisplayState
  name: string | null
  intent: string | null
  createdAt: string | null   // ISO 8601
  updatedAt: string | null   // ISO 8601
  pinned: boolean
}

export interface AgentsData {
  jobs: AgentJob[]
  configured: true            // always true — no API key required for filesystem
}

// ─── Zod schema for state.json ───────────────────────────────────────────────
//
// .passthrough() tolerates unknown extra keys (Python daemon adds new fields freely).
// All fields optional — partial/truncated files → 'unreadable', not crash.
// name: z.string().optional() (Pitfall 2: Python None → JSON null; null is
//   not 'string', safeParse will fail → unreadable for null value, but we
//   handle null name at the schema level with nullable)

const JobStateSchema = z.object({
  state: z.string().optional(),
  name: z.string().nullable().optional(),       // Pitfall 2: can be null (Python None)
  intent: z.string().nullable().optional(),
  createdAt: z.string().datetime({ offset: true }).optional(),
  updatedAt: z.string().datetime({ offset: true }).optional(),
  firstTerminalAt: z.string().datetime({ offset: true }).nullable().optional(),
  daemonShort: z.string().optional(),
}).passthrough()

// ─── State mapping (UI-SPEC § State Value → Display Mapping) ─────────────────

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

// ─── Sort order constants ─────────────────────────────────────────────────────

const GROUP_RANK: Record<DisplayState, number> = {
  running:     0,
  blocked:     1,
  failed:      2,
  done:        3,
  stopped:     4,
  unreadable:  5,
}

// Terminal states that are hidden after 24h (non-pinned only)
const TERMINAL_STATES = new Set<DisplayState>(['done', 'stopped'])

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000

// ─── AgentsProvider ───────────────────────────────────────────────────────────

export class AgentsProvider implements PanelProvider<AgentsData> {
  readonly id = 'agents'
  lastFetchedAt: Date | null = null

  async fetch(): Promise<AgentsData> {
    // Resolve jobs dir lazily inside fetch() so DAILYDASH_JOBS_DIR test override applies.
    // resolve() makes the base absolute even when DAILYDASH_JOBS_DIR is relative (e.g.
    // './jobs') — without it, the traversal guard below compares an absolute statePath
    // against a relative base, never matches, and silently drops every job (CR-01).
    const JOBS_DIR = resolve(process.env.DAILYDASH_JOBS_DIR ?? join(homedir(), '.claude', 'jobs'))
    const PINS_PATH = join(JOBS_DIR, 'pins.json')

    // ── Step 1: Read pinned IDs (empty array if missing/malformed) ──────────
    let pinnedIds: string[] = []
    if (existsSync(PINS_PATH)) {
      try {
        const raw = JSON.parse(readFileSync(PINS_PATH, 'utf-8'))
        if (Array.isArray(raw)) {
          pinnedIds = raw.filter((x): x is string => typeof x === 'string')
        }
      } catch {
        // malformed pins.json — treat as no pins
      }
    }

    // ── Step 2: Scan job directories ─────────────────────────────────────────
    let entries: string[] = []
    try {
      entries = readdirSync(JOBS_DIR, { withFileTypes: true })
        .filter((d) => d.isDirectory())    // Pitfall 7: excludes pins.json and other files
        .map((d) => d.name)
    } catch {
      // ~/.claude/jobs/ doesn't exist yet — return empty, not error (AG-01)
      this.lastFetchedAt = new Date()
      return { jobs: [], configured: true }
    }

    // ── Step 3: Per-job degrade loop (AG-03 / Pitfall 1) ─────────────────────
    const rawJobs: AgentJob[] = []
    for (const id of entries) {
      const statePath = join(JOBS_DIR, id, 'state.json')

      // Path traversal guard — defense-in-depth (Pitfall 6 / T-03-01).
      // readdirSync entries are already safe, but we guard explicitly. JOBS_DIR is
      // resolved (absolute) above, so containment is a real comparison: the resolved
      // statePath must be the expected file under JOBS_DIR/<id>/, or live somewhere
      // beneath JOBS_DIR (CR-01).
      const resolved = resolve(statePath)
      if (
        resolved !== join(JOBS_DIR, id, 'state.json') &&
        !resolved.startsWith(JOBS_DIR + sep)
      ) {
        continue
      }

      // AG-03 case: directory exists but no state.json (e.g., feb954c3/)
      if (!existsSync(statePath)) {
        rawJobs.push({
          id,
          state: 'unreadable',
          name: null,
          intent: null,
          createdAt: null,
          updatedAt: null,
          pinned: pinnedIds.includes(id),
        })
        continue
      }

      // AG-03 case: malformed JSON
      let raw: unknown
      try {
        raw = JSON.parse(readFileSync(statePath, 'utf-8'))
      } catch {
        rawJobs.push({
          id,
          state: 'unreadable',
          name: null,
          intent: null,
          createdAt: null,
          updatedAt: null,
          pinned: pinnedIds.includes(id),
        })
        continue
      }

      // AG-03 case: Zod schema validation failure
      // Only .safeParse() used here — never .parse() (which throws)
      const parsed = JobStateSchema.safeParse(raw)
      if (!parsed.success) {
        rawJobs.push({
          id,
          state: 'unreadable',
          name: null,
          intent: null,
          createdAt: null,
          updatedAt: null,
          pinned: pinnedIds.includes(id),
        })
        continue
      }

      const d = parsed.data
      rawJobs.push({
        id,
        state: mapState(d.state),
        name: d.name ?? null,
        intent: d.intent ?? null,
        createdAt: d.createdAt ?? null,
        updatedAt: d.updatedAt ?? null,
        pinned: pinnedIds.includes(id),
      })
    }

    // ── Step 4: Apply ordering + filter (Pitfall 8 order matters!) ───────────
    //
    // Order of operations:
    //   1. Extract pinned jobs first (preserving pins.json order) — BEFORE recency filter
    //   2. Apply 24h recency filter to NON-pinned terminal jobs only
    //   3. Sort non-pinned by group rank, then by updatedAt descending within group
    //   4. Concatenate: pinned-first + sorted-rest

    // 1. Split pinned from non-pinned (pins.json order preserved)
    const pinnedJobs: AgentJob[] = []
    for (const pinnedId of pinnedIds) {
      const job = rawJobs.find((j) => j.id === pinnedId)
      if (job) pinnedJobs.push(job)
    }
    const nonPinnedJobs = rawJobs.filter((j) => !j.pinned)

    // 2. Filter non-pinned terminal jobs older than 24h
    const now = Date.now()
    const filteredNonPinned = nonPinnedJobs.filter((job) => {
      if (!TERMINAL_STATES.has(job.state)) {
        // Non-terminal (running, blocked, failed, unreadable) — always show
        return true
      }
      // Terminal (done, stopped): show only if updatedAt is within 24h
      if (job.updatedAt === null) {
        // No updatedAt → cannot determine recency → hide terminal job
        return false
      }
      const updatedMs = new Date(job.updatedAt).getTime()
      return now - updatedMs < TWENTY_FOUR_HOURS_MS
    })

    // 3. Sort non-pinned by group rank, then by updatedAt descending within group
    const sortedNonPinned = filteredNonPinned.sort((a, b) => {
      const rankA = GROUP_RANK[a.state] ?? 5
      const rankB = GROUP_RANK[b.state] ?? 5
      if (rankA !== rankB) return rankA - rankB
      // Within group: sort by updatedAt descending (most recent first); null sorts last
      const tsA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0
      const tsB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0
      return tsB - tsA
    })

    // 4. Concatenate: pinned-first + sorted non-pinned
    const jobs = [...pinnedJobs, ...sortedNonPinned]

    this.lastFetchedAt = new Date()
    return { jobs, configured: true }
  }

  // D-12: no cache — filesystem reads are cheap, no rate limit
  async getOrFetch(_maxAgeMs: number): Promise<AgentsData> {
    return this.fetch()
  }
}

// A4: Singleton export — never re-instantiate per request
export const agentsProvider = new AgentsProvider()
