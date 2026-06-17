/**
 * API client — client-side wiring for the Hono BFF.
 *
 * fetchLoad() hits GET /api/load (via Vite proxy → Hono :4000).
 * useDashboardLoad() wraps it in TanStack Query with staleTime: Infinity
 * (load is a once-per-session write side effect — no re-fetching needed).
 *
 * fetchUptime() / useUptime() hit GET /api/uptime?lastOpenedAt=<encoded>.
 * useUptime() polls every 60s (UP-03 / D-09) and keys on lastOpenedAt so a
 * new session re-keys the cache. refetch() is exposed for Plan 05's manual
 * refresh control (UX-03).
 *
 * Contract from Plan 01: GET /api/load → { lastOpenedAt: string | null }
 * Contract from Plan 03: GET /api/uptime → PanelResponse<UptimeData>
 */
import { useQuery } from '@tanstack/react-query'
import { useUIStore } from '@/store/ui-state'

export interface LoadResponse {
  lastOpenedAt: string | null
}

/**
 * Fetch the dashboard load state from the backend.
 * Throws if the response is not ok.
 */
export async function fetchLoad(): Promise<LoadResponse> {
  const res = await fetch('/api/load')
  if (!res.ok) {
    throw new Error(`Failed to load dashboard state: ${res.status} ${res.statusText}`)
  }
  return res.json() as Promise<LoadResponse>
}

/**
 * TanStack Query hook for the dashboard load call.
 * staleTime: Infinity — only fetch once per session (lastOpenedAt is a write
 * side effect on the backend; re-fetching would overwrite the timestamp).
 */
export function useDashboardLoad() {
  return useQuery({
    queryKey: ['dashboard-load'],
    queryFn: fetchLoad,
    staleTime: Infinity,
  })
}

// ─── Uptime panel ─────────────────────────────────────────────────────────────

/**
 * Client-side mirror of the server PanelResponse<UptimeData> envelope.
 * Defined here to avoid importing from the server directory.
 * The hook returns the envelope verbatim — no transformation on the client.
 */
/**
 * Client-side mirror of server's UptimeMonitor (server/providers/uptime.ts).
 * The server normalizes numeric API status codes to displayStatus strings.
 */
export interface UptimeMonitor {
  id: number
  friendly_name: string
  url: string
  status: 'up' | 'down' | 'paused' | 'unknown'
}

/**
 * Client-side mirror of server's DigestEntry (server/providers/uptime.ts).
 * Type 'recovered' = outage ended; type 'ongoing' = still down at time of fetch.
 */
export interface UptimeDigestEntry {
  monitorName: string
  type: 'recovered' | 'ongoing'
  /** For 'recovered': downtime in seconds */
  durationSeconds?: number
  /** For 'recovered': unix timestamp when monitor came back up */
  recoveredAt?: number
  /** For 'ongoing': elapsed seconds since outage started */
  elapsedSeconds?: number
  /** For 'ongoing': unix timestamp when outage started */
  outageStartedAt?: number
  /** Sort key for most-recent-first ordering */
  sortKey: number
}

export interface UptimeData {
  monitors: UptimeMonitor[]
  digest: UptimeDigestEntry[]
  lastOpenedAt: string | null
  /** CR-02: true = key present; false = no key configured (shows ConfigBlock) */
  configured: boolean
}

export interface UptimePanelResponse {
  data: UptimeData | null
  lastFetchedAt: string | null
  error: string | null
}

/**
 * Fetch uptime data from the BFF route.
 * Sends lastOpenedAt as a query param so the backend can compute the digest.
 * Throws `Uptime fetch failed: <status>` when the response is not ok (T-02-09: never
 * calls api.uptimerobot.com directly — only the local /api/uptime BFF route).
 */
export async function fetchUptime(lastOpenedAt: string | null): Promise<UptimePanelResponse> {
  const params = lastOpenedAt
    ? `?lastOpenedAt=${encodeURIComponent(lastOpenedAt)}`
    : ''
  const res = await fetch(`/api/uptime${params}`)
  if (!res.ok) {
    throw new Error(`Uptime fetch failed: ${res.status}`)
  }
  return res.json() as Promise<UptimePanelResponse>
}

/**
 * TanStack Query hook for uptime panel data.
 *
 * - queryKey includes lastOpenedAt so a new session re-keys the cache (UP-03 / D-09).
 * - refetchInterval: 60_000ms / staleTime: 55_000ms — combined with the backend
 *   getOrFetch(60_000) cache, poll volume stays well under the UptimeRobot rate limit
 *   (T-02-08 mitigation).
 * - refetch() is exposed by useQuery for Plan 05's manual refresh button (UX-03).
 */
export function useUptime() {
  const lastOpenedAt = useUIStore((s) => s.lastOpenedAt)

  return useQuery({
    queryKey: ['uptime', lastOpenedAt],
    queryFn: () => fetchUptime(lastOpenedAt),
    refetchInterval: 60_000,
    staleTime: 55_000,
  })
}

// ─── Agents panel ─────────────────────────────────────────────────────────────

/**
 * Client-side mirror of server's DisplayState (server/providers/agents.ts).
 */
export type DisplayState = 'running' | 'blocked' | 'done' | 'stopped' | 'failed' | 'unreadable'

/**
 * Client-side mirror of server's AgentJob (server/providers/agents.ts).
 */
export interface AgentJob {
  id: string
  state: DisplayState
  name: string | null
  intent: string | null
  createdAt: string | null   // ISO 8601
  updatedAt: string | null   // ISO 8601
  pinned: boolean
}

/**
 * Client-side mirror of server's AgentsData (server/providers/agents.ts).
 */
export interface AgentsData {
  jobs: AgentJob[]
  configured: true
}

/**
 * Client-side mirror of server PanelResponse<AgentsData> envelope.
 */
export interface AgentsPanelResponse {
  data: AgentsData | null
  lastFetchedAt: string | null
  error: string | null
}

/**
 * Fetch agents data from the BFF route.
 * Throws `Agents fetch failed: <status>` when the response is not ok.
 */
export async function fetchAgents(): Promise<AgentsPanelResponse> {
  const res = await fetch('/api/agents')
  if (!res.ok) {
    throw new Error(`Agents fetch failed: ${res.status}`)
  }
  return res.json() as Promise<AgentsPanelResponse>
}

/**
 * TanStack Query hook for agents panel data.
 *
 * - queryKey: static ['agents'] — no dynamic params needed (no lastOpenedAt)
 * - refetchInterval: 60_000ms — 60s poll cadence per D-11
 * - staleTime: 0 — WR-06: unlike useUptime (whose 55s staleTime protects the
 *   UptimeRobot rate limit + backend cache), the agents provider has NO backend
 *   cache (getOrFetch ignores maxAgeMs, D-12) and reads the local filesystem.
 *   There is no rate limit to protect, so the uptime-specific staleTime tuning is
 *   inapplicable here; data is always considered fresh-enough to refetch on the poll.
 * - refetch() exposed for manual refresh button (UX-03)
 */
export function useAgents() {
  return useQuery({
    queryKey: ['agents'],
    queryFn: fetchAgents,
    refetchInterval: 60_000,
    staleTime: 0,
  })
}

// ─── Notes panel ──────────────────────────────────────────────────────────────

/**
 * Client-side mirror of server's NoteProject (server/providers/notes.ts).
 */
export interface NoteProject {
  projectDir: string
  name: string
  status: string | null
  phase: number | null
  milestone_name: string | null
  last_activity: string | null  // ISO 8601 datetime or null
  todos: string[]
  stateAvailable: boolean
  todosAvailable: boolean
}

/**
 * Client-side mirror of server's NotesData (server/providers/notes.ts).
 */
export interface NotesData {
  projects: NoteProject[]
}

/**
 * Client-side mirror of server PanelResponse<NotesData> envelope.
 */
export interface NotesPanelResponse {
  data: NotesData | null
  lastFetchedAt: string | null
  error: string | null
}

/**
 * Fetch notes data from the BFF route.
 * Throws `Notes fetch failed: <status>` when the response is not ok.
 */
export async function fetchNotes(): Promise<NotesPanelResponse> {
  const res = await fetch('/api/notes')
  if (!res.ok) {
    throw new Error(`Notes fetch failed: ${res.status}`)
  }
  return res.json() as Promise<NotesPanelResponse>
}

/**
 * TanStack Query hook for notes panel data.
 *
 * - queryKey: static ['notes'] — no dynamic params needed (no lastOpenedAt)
 * - refetchInterval: 60_000ms — 60s poll cadence per D-11
 * - staleTime: 0 — WR-06: like useAgents, the notes provider has NO backend cache
 *   (getOrFetch ignores maxAgeMs, D-12) and reads the local filesystem. The 55s
 *   staleTime is a useUptime rate-limit/cache concern that does not apply here.
 * - refetch() exposed for manual refresh button (UX-03)
 */
export function useNotes() {
  return useQuery({
    queryKey: ['notes'],
    queryFn: fetchNotes,
    refetchInterval: 60_000,
    staleTime: 0,
  })
}
