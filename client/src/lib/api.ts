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
 * Contract from Plan 04: GET /api/email → PanelResponse<EmailData>
 *   POST /api/email/modify { id, action, labelId? } → { ok: boolean }
 *   GET /api/labels → { labels: Label[] }
 * Contract from Plan 06: GET /api/calendar → PanelResponse<CalendarData>
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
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

// ─── Email panel ───────────────────────────────────────────────────────────────

/**
 * Client-side mirror of server's EmailMessage (server/providers/email.ts).
 * T-04-17: these fields are untrusted email content — rendered via React text
 * children only; never via dangerouslySetInnerHTML.
 */
export interface EmailMessage {
  id: string
  from: string
  subject: string
  snippet: string
  internalDate: string
  isUnread: boolean
  /** true = this message is in the local pinned_emails table; renders at the top */
  isPinned: boolean
}

/**
 * Client-side mirror of server's EmailData (server/providers/email.ts).
 * authenticated:false → ConnectBlock (D-01).
 */
export interface EmailData {
  emails: EmailMessage[]
  unreadCount: number
  authenticated: boolean
}

/**
 * Client-side mirror of server PanelResponse<EmailData> envelope.
 * error may be 'AUTH_ERROR' → ReconnectBlock (D-02).
 */
export interface EmailPanelResponse {
  data: EmailData | null
  lastFetchedAt: string | null
  error: string | null
}

/**
 * Client-side mirror of a Gmail label entry (server/routes/labels.ts).
 * T-04-18: label names rendered as text in CommandItem — never as HTML.
 */
export interface Label {
  id: string
  name: string
}

/**
 * Fetch email data from the BFF route.
 * Sends lastOpenedAt as a query param so the backend can compute the window.
 * Throws `Email fetch failed: <status>` when the response is not ok.
 */
export async function fetchEmail(lastOpenedAt: string | null): Promise<EmailPanelResponse> {
  const params = lastOpenedAt
    ? `?lastOpenedAt=${encodeURIComponent(lastOpenedAt)}`
    : ''
  const res = await fetch(`/api/email${params}`)
  if (!res.ok) {
    throw new Error(`Email fetch failed: ${res.status}`)
  }
  return res.json() as Promise<EmailPanelResponse>
}

/**
 * Fetch available Gmail labels from the BFF route.
 * Throws `Labels fetch failed: <status>` when the response is not ok.
 */
export async function fetchLabels(): Promise<{ labels: Label[] }> {
  const res = await fetch('/api/labels')
  if (!res.ok) {
    throw new Error(`Labels fetch failed: ${res.status}`)
  }
  return res.json() as Promise<{ labels: Label[] }>
}

/**
 * TanStack Query hook for email panel data.
 *
 * - queryKey: ['email', lastOpenedAt] — keyed on lastOpenedAt so a new session
 *   re-keys the cache and fetches the correct time window (mirrors useUptime).
 * - refetchInterval: 300_000ms / staleTime: 290_000ms — 5-min poll cadence per
 *   UI-SPEC email poll contract; staleTime just under interval to avoid unnecessary
 *   duplicate fetches from the backend cache (EM-01 / D-08).
 * - refetch() exposed for manual refresh button (UX-03)
 */
export function useEmail() {
  const lastOpenedAt = useUIStore((s) => s.lastOpenedAt)

  return useQuery({
    queryKey: ['email', lastOpenedAt],
    queryFn: () => fetchEmail(lastOpenedAt),
    refetchInterval: 300_000,
    staleTime: 290_000,
  })
}

/**
 * TanStack Query hook for Gmail labels.
 *
 * - staleTime: Infinity — labels rarely change; no poll needed
 * - refetchOnWindowFocus: false — avoid unnecessary label re-fetches on tab switch
 */
export function useLabels() {
  return useQuery({
    queryKey: ['labels'],
    queryFn: fetchLabels,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
}

/**
 * Mutation: archive an email (remove from INBOX) — optimistic D-04.
 * onMutate: removes row immediately; onError: restores on failure; onSettled: re-fetches.
 */
export function useArchiveEmail() {
  const queryClient = useQueryClient()
  return useMutation({
    // WR-03: fetch only rejects on network failure — a 4xx/5xx resolves. Throw on
    // non-ok so onError rollback fires; otherwise a server-rejected archive is treated
    // as success and the email silently reappears on the next poll with no error shown.
    mutationFn: async (messageId: string) => {
      const res = await fetch('/api/email/modify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: messageId, action: 'archive' }),
      })
      if (!res.ok) throw new Error(`Archive failed: ${res.status}`)
      return res.json()
    },
    onMutate: async (messageId) => {
      await queryClient.cancelQueries({ queryKey: ['email'] })
      const previous = queryClient.getQueryData<EmailPanelResponse>(['email'])
      queryClient.setQueryData<EmailPanelResponse>(['email'], (old) => {
        if (!old?.data) return old
        return {
          ...old,
          data: {
            ...old.data,
            emails: old.data.emails.filter((e) => e.id !== messageId),
          },
        }
      })
      return { previous }
    },
    onError: (_err, _messageId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['email'], context.previous)
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['email'] })
    },
  })
}

/**
 * Mutation: mark an email as read (remove UNREAD label) — optimistic D-04.
 * onMutate: flips isUnread to false + decrements unreadCount; onError: restores.
 */
export function useMarkEmailRead() {
  const queryClient = useQueryClient()
  return useMutation({
    // WR-03: throw on non-ok so onError rollback fires (a failed mark-read must roll back).
    mutationFn: async (messageId: string) => {
      const res = await fetch('/api/email/modify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: messageId, action: 'mark-read' }),
      })
      if (!res.ok) throw new Error(`Mark-read failed: ${res.status}`)
      return res.json()
    },
    onMutate: async (messageId) => {
      await queryClient.cancelQueries({ queryKey: ['email'] })
      const previous = queryClient.getQueryData<EmailPanelResponse>(['email'])
      queryClient.setQueryData<EmailPanelResponse>(['email'], (old) => {
        if (!old?.data) return old
        // WR-02: only decrement the badge if this message is currently unread in the
        // cache. The server unreadCount is the true INBOX label count (independent of
        // the 25-row display cap), so a double-click or a repeat mark-read on an
        // already-read row must not drive the optimistic count below the real value.
        const wasUnread = old.data.emails.find((e) => e.id === messageId)?.isUnread ?? false
        return {
          ...old,
          data: {
            ...old.data,
            unreadCount: wasUnread
              ? Math.max(0, old.data.unreadCount - 1)
              : old.data.unreadCount,
            emails: old.data.emails.map((e) =>
              e.id === messageId ? { ...e, isUnread: false } : e
            ),
          },
        }
      })
      return { previous }
    },
    onError: (_err, _messageId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['email'], context.previous)
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['email'] })
    },
  })
}

/**
 * Mutation: toggle a pin on an email — optimistic re-order.
 *
 * Mirrors useArchiveEmail's optimistic pattern: cancel → snapshot → setQueryData →
 * return { previous }; onError: restore; onSettled: invalidate.
 *
 * Optimistic update: flips isPinned on the matching row immediately. The full
 * re-sort (pinned group to top) happens on the next refetch; the optimistic
 * toggle at least reflects the user's intent immediately.
 */
export function usePinEmail() {
  const queryClient = useQueryClient()
  return useMutation({
    // WR-03: throw on non-ok so onError rollback fires.
    mutationFn: async ({ id, pinned }: { id: string; pinned: boolean }) => {
      const res = await fetch('/api/email/pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, pinned }),
      })
      if (!res.ok) throw new Error(`Pin failed: ${res.status}`)
      return res.json()
    },
    onMutate: async ({ id, pinned }) => {
      await queryClient.cancelQueries({ queryKey: ['email'] })
      const previous = queryClient.getQueryData<EmailPanelResponse>(['email'])
      queryClient.setQueryData<EmailPanelResponse>(['email'], (old) => {
        if (!old?.data) return old
        return {
          ...old,
          data: {
            ...old.data,
            emails: old.data.emails.map((e) =>
              e.id === id ? { ...e, isPinned: pinned } : e
            ),
          },
        }
      })
      return { previous }
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['email'], context.previous)
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['email'] })
    },
  })
}

/**
 * Mutation: apply a Gmail label to an email.
 *
 * WR-04: apply-label makes no visible row change, so there is no optimistic write to
 * protect. The previous onMutate cancelled the in-flight email query and snapshotted
 * the cache for a rollback that restored a cache it never changed — a no-op that could
 * actually clobber a concurrent archive/mark-read mutation's pending optimistic state
 * if they interleaved (the snapshot predates the other mutation's write). Dropping the
 * cancel/snapshot/rollback removes that hazard; only onSettled invalidation remains.
 */
export function useApplyLabel() {
  const queryClient = useQueryClient()
  return useMutation({
    // WR-03: throw on non-ok so a failed apply-label surfaces an error instead of
    // resolving as a silent success.
    mutationFn: async ({ messageId, labelId }: { messageId: string; labelId: string }) => {
      const res = await fetch('/api/email/modify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: messageId, action: 'apply-label', labelId }),
      })
      if (!res.ok) throw new Error(`Apply-label failed: ${res.status}`)
      return res.json()
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['email'] })
    },
  })
}

// ─── Calendar panel ────────────────────────────────────────────────────────────

/**
 * Client-side mirror of server's CalendarEvent (server/providers/calendar.ts).
 * T-04-21: event titles are untrusted input — rendered via React text children
 * only; never via dangerouslySetInnerHTML.
 */
export interface CalendarEvent {
  id: string
  title: string
  /** ISO 8601; null for all-day events */
  startDateTime: string | null
  /** YYYY-MM-DD; non-null only for all-day events */
  startDate: string | null
  /** ISO 8601; null for all-day events */
  endDateTime: string | null
  /** YYYY-MM-DD; non-null only for all-day events */
  endDate: string | null
  isAllDay: boolean
}

/**
 * Client-side mirror of server's CalendarData (server/providers/calendar.ts).
 * authenticated:false → ConnectBlock (D-01).
 */
export interface CalendarData {
  /**
   * Flat ordered list spanning today + upcoming horizon (~14 days), declined filtered.
   * All-day events appear before timed events in the global ordering.
   * Client groups by local calendar day for rendering (CalendarPanel).
   */
  events: CalendarEvent[]
  /** false → panel renders Connect state (D-01) */
  authenticated: boolean
}

/**
 * Client-side mirror of server PanelResponse<CalendarData> envelope.
 * error may be 'AUTH_ERROR' → ReconnectBlock (D-02).
 */
export interface CalendarPanelResponse {
  data: CalendarData | null
  lastFetchedAt: string | null
  error: string | null
}

/**
 * Fetch calendar data from the BFF route.
 * Throws `Calendar fetch failed: <status>` when the response is not ok.
 */
export async function fetchCalendar(): Promise<CalendarPanelResponse> {
  const res = await fetch('/api/calendar')
  if (!res.ok) {
    throw new Error(`Calendar fetch failed: ${res.status}`)
  }
  return res.json() as Promise<CalendarPanelResponse>
}

/**
 * TanStack Query hook for calendar panel data.
 *
 * - queryKey: static ['calendar'] — no dynamic params needed
 * - refetchInterval: 600_000ms / staleTime: 590_000ms — 10-min poll cadence per
 *   UI-SPEC calendar poll contract (CL-01).
 * - refetch() exposed for manual refresh button (UX-03)
 */
export function useCalendar() {
  return useQuery({
    queryKey: ['calendar'],
    queryFn: fetchCalendar,
    refetchInterval: 600_000,
    staleTime: 590_000,
  })
}

// ─── Weather ──────────────────────────────────────────────────────────────────

/**
 * Client-side mirror of server WeatherData shape.
 * Backend returns raw WMO codes; WMO → Lucide icon mapping is client-side only
 * (presentational transform per Architectural Responsibility Map).
 */
export interface WeatherDataClient {
  current: {
    temp: number
    code: number
    feelsLike: number
    humidity: number
    wind: number
  }
  daily: {
    tempMax: number
    tempMin: number
    code: number
    precipProb: number
  }
  hourly: Array<{ time: string; temp: number; code: number }>
  /** Display-only location label or null when config lat/lng is used */
  location: string | null
}

/** Client-side mirror of PanelResponse<WeatherData> */
export interface WeatherPanelResponse {
  data: WeatherDataClient | null
  lastFetchedAt: string | null
  error: string | null
}

/**
 * Fetch weather data from the BFF route.
 * Throws `Weather fetch failed: <status>` when the response is not ok.
 */
export async function fetchWeather(): Promise<WeatherPanelResponse> {
  const res = await fetch('/api/weather')
  if (!res.ok) {
    throw new Error(`Weather fetch failed: ${res.status}`)
  }
  return res.json() as Promise<WeatherPanelResponse>
}

/**
 * TanStack Query hook for weather panel data.
 *
 * - queryKey: static ['weather'] — no dynamic params
 * - refetchInterval: 600_000ms / staleTime: 590_000ms — 10-min poll cadence (WX-01)
 * - refetch() exposed for manual Retry button (D-05)
 */
export function useWeather() {
  return useQuery({
    queryKey: ['weather'],
    queryFn: fetchWeather,
    refetchInterval: 600_000,
    staleTime: 590_000,
  })
}

// ─── Config / Quick Links ─────────────────────────────────────────────────────

/** A single quick link entry from config.json */
export interface QuickLink {
  label: string
  url: string
  icon?: string
}

/**
 * Client-side mirror of the GET /api/config response.
 * Only public config fields are returned by the server (T-05-05).
 */
export interface ConfigResponse {
  quickLinks: QuickLink[]
  location?: { lat?: number; lng?: number }
}

/**
 * Fetch the public config fields from the BFF route.
 * Throws `Config fetch failed: <status>` when the response is not ok.
 */
export async function fetchConfig(): Promise<ConfigResponse> {
  const res = await fetch('/api/config')
  if (!res.ok) {
    throw new Error(`Config fetch failed: ${res.status}`)
  }
  return res.json() as Promise<ConfigResponse>
}

/**
 * TanStack Query hook for the quick-links config.
 *
 * - queryKey: static ['config'] — config.json doesn't change at runtime
 * - staleTime: Infinity — no polling; the file is only read once per session
 * - refetchOnWindowFocus: false — mirrors useLabels static-stale pattern
 * - refetch() exposed for the manual Refresh button in QuickLinksPanel
 */
export function useConfig() {
  return useQuery({
    queryKey: ['config'],
    queryFn: fetchConfig,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
}

// ─── Destination panel ────────────────────────────────────────────────────────

/**
 * Client-side mirror of server's DestinationData (server/providers/destination.ts).
 * Do NOT import across the server/client boundary — mirror the shape here.
 */
export interface DestinationData {
  city: string
  country: string
  hook: string
  imageAvailable: boolean
  slug: string
}

/**
 * Client-side mirror of server PanelResponse<DestinationData> envelope.
 */
export interface DestinationPanelResponse {
  data: DestinationData | null
  lastFetchedAt: string | null
  error: string | null
}

/**
 * Fetch destination data from the BFF route.
 * Throws `Destination fetch failed: <status>` when the response is not ok.
 */
export async function fetchDestination(): Promise<DestinationPanelResponse> {
  const res = await fetch('/api/destination')
  if (!res.ok) {
    throw new Error(`Destination fetch failed: ${res.status}`)
  }
  return res.json() as Promise<DestinationPanelResponse>
}

/**
 * TanStack Query hook for destination panel data.
 *
 * - queryKey: static ['destination'] — no dynamic param (CONTEXT D-05)
 * - refetchInterval: 60_000ms — 60s poll cadence (UI-SPEC § API Shape)
 * - staleTime: 0 — no cache, filesystem reads are cheap (matches useNotes/useAgents)
 * - refetch() exposed for manual refresh button
 */
export function useDestination() {
  return useQuery({
    queryKey: ['destination'],
    queryFn: fetchDestination,
    refetchInterval: 60_000,
    staleTime: 0,
  })
}
