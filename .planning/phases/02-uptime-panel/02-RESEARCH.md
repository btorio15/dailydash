# Phase 2: Uptime Panel - Research

**Researched:** 2026-06-13
**Domain:** UptimeRobot API v2, Hono BFF provider pattern, TanStack Query polling, React panel state management
**Confidence:** MEDIUM-HIGH (API shape verified from official swagger + legacy docs; log `duration` semantics verified from multiple sources; free-plan `logs_start_date` restriction confirmed from official swagger)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Digest computed from UptimeRobot's event logs (`getMonitors` with `logs=1`), filtered to events after `lastOpenedAt`. No local event database.
- **D-02:** SQLite/Drizzle NOT introduced in Phase 2. No local history store.
- **D-03:** One line per outage, pairing down event with recovery, duration front-and-center.
- **D-04:** Ongoing outages included and flagged "still down" with elapsed time.
- **D-05:** Digest entries ordered most-recent-first. Clean-state copy locked: "No outages since you last opened dailydash".
- **D-06:** Monitors ordered down → paused → up. Within each group, preserve UptimeRobot's configured order. Sort on the backend.
- **D-07:** Paused monitors shown with `opacity: 0.55` + amber "PAUSED" badge.
- **D-08:** Status colors from Phase 1 tokens — `--status-up`, `--status-down`, `--status-paused`, `--status-unknown`. No new colors.
- **D-09:** Auto-poll every 60s via TanStack Query `refetchInterval`. Manual refresh forces immediate refetch.
- **D-10:** No API key → config/empty state (not error). API failure → error state with "Retry Connection". Zero monitors → empty state.
- **D-11:** "Last updated" format: "Updated 2m ago" / "just now" (< 60s). Locked by UI-SPEC.

### Claude's Discretion
- Exact `/api/uptime` route shape and `UptimeProvider` class implementation (must conform to `PanelProvider<TData>` + `PanelResponse<TData>` contracts from Phase 1).
- How the 60s server cache is implemented (in-memory via `getOrFetch(maxAgeMs)` — the established Phase 1 contract; no external cache).
- Mapping UptimeRobot numeric status/log-type codes to the up/down/paused model and computing outage durations from log timestamps.
- Adapting the existing `UptimeSkeleton` (4 shimmer rows) for the real two-section layout.

### Deferred Ideas (OUT OF SCOPE)
- SQLite + Drizzle local event store.
- Per-monitor response-time sparkline + 7-day uptime % badge (UP-04, v1.x).
- Auto-refresh on tab/window focus (UX-06, v1.x).
- Historical uptime analytics.
- node-cron background poller.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| UP-01 | User sees current status (up/down/paused) and name for every UptimeRobot monitor | Verified API `status` field codes (0/2/8/9) + `friendly_name` field; backend sorts by status priority (D-06) |
| UP-02 | User sees "since last opened" digest of down/recovery events with durations | Digest algorithm section; logs type codes (1=down, 2=up); `duration` field in seconds; `lastOpenedAt` filter; free-plan workaround for `logs_start_date` restriction |
| UP-03 | Uptime data refreshes on open + manual refresh via backend cache respecting rate limit | 60s `getOrFetch(maxAgeMs)` cache; 10 req/min rate limit; single batched call pattern; TanStack Query `refetchInterval: 60_000` |
| UX-01 | Each panel independently shows loading/empty/error states without blocking other panels | TanStack Query independent `useUptime` hook; 6 panel states documented (loading, refresh, error, config/no-key, empty/no-monitors, populated) |
| UX-02 | Each panel shows "last updated" relative timestamp | `lastFetchedAt` from `PanelResponse`; "Updated Nm ago" / "just now" format; `PanelShell` caption row updated by `useUptime` hook |
| UX-03 | Each panel has a manual refresh control | `refetch()` from TanStack Query; `PanelShell` refresh button already wired — Phase 2 passes `onRefresh` prop and connects it |
</phase_requirements>

---

## Summary

Phase 2 implements the first concrete `PanelProvider` against the Phase 1 contract, proving the full browser → Hono → UptimeRobot → cache → panel loop. The domain divides cleanly into three problems: (1) calling the UptimeRobot v2 API correctly, (2) computing the "since last open" digest from raw log events, and (3) wiring the provider/route/hook/component into the Phase 1 patterns without reinventing them.

The single most important API finding is a **free-plan restriction**: `logs_start_date` and `logs_end_date` (which would let the API return only events since `lastOpenedAt`) are **Pro Plan only**. On the free plan, the workaround is: pass `logs=1` (no date params), receive all available logs in the response, and filter server-side by `log.datetime > Math.floor(lastOpenedAt / 1000)`. This is the correct digest algorithm for the expected user (free plan). The response includes `duration` in seconds for each log entry — for type=1 (down) events, this is the duration of the downtime; for type=2 (up) events, this is the time spent in the up state before the next event. Digest computation only needs type=1 `duration` for completed outages and a live elapsed-time calculation for ongoing ones (monitors currently at status 8/9).

The Phase 1 provider contract (`PanelProvider<TData>` with `getOrFetch(maxAgeMs)`) maps cleanly onto the 60s cache requirement. The `UptimeProvider` class is straightforward: one `fetch()` method that POSTs to UptimeRobot, one `getOrFetch(60_000)` that uses the in-memory cache, and one `lastFetchedAt` property. The Hono route returns `PanelResponse<UptimeData>` — same envelope as every future panel.

**Primary recommendation:** Implement `UptimeProvider` with `getOrFetch(60_000)`, filter logs server-side for the digest (free-plan safe), sort monitors by status priority before returning, and wire the panel via a `useUptime` hook with `refetchInterval: 60_000`. No new packages needed.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Live monitor status (up/down/paused) | API/Backend (Hono) | Browser/Client (render) | API key never reaches browser (FND-02); backend fetches, sorts, and returns the status list |
| Down-event digest computation | API/Backend (Hono) | — | Filtering and pairing log events by timestamp is pure data logic; belongs with the data source, not the renderer |
| 60s response cache | API/Backend (Hono) | — | Cache absorbs frontend polls; browser never calls UptimeRobot directly |
| Rate-limit protection | API/Backend (Hono) | — | Only the backend calls UptimeRobot; a single cache gate protects the 10 req/min limit |
| Panel state (loading/error/empty/populated) | Browser/Client (TanStack Query) | — | TanStack Query owns server-state lifecycle in the browser |
| "Last updated" relative timestamp | Browser/Client | — | Computed client-side from `lastFetchedAt` ISO string in the response |
| Monitor sort order (down → paused → up) | API/Backend (Hono) | — | D-06 locks this; frontend renders in received order |
| Digest sort order (most-recent-first) | API/Backend (Hono) | — | D-05 locks this; frontend renders in received order |
| Manual refresh trigger | Browser/Client | — | `refetch()` from `useQuery`; hits the backend which respects the cache (or bypasses on forced refetch) |

---

## Standard Stack

### Already Installed — No New Packages

Phase 2 requires zero new package installs. All dependencies were established in Phase 1:

| Library | Location | Version | Purpose in Phase 2 |
|---------|----------|---------|---------------------|
| `hono` | `server/` | 4.12.25 | New `/api/uptime` route |
| `zod` | `server/` | 4.4.3 | Validate `UptimeProvider` response shape |
| `@tanstack/react-query` | `client/` | 5.101.0 | `useUptime` hook with `refetchInterval: 60_000` |
| `framer-motion` | `client/` | 12.40.0 | Panel opacity transition during refresh (inherited) |
| `lucide-react` | `client/` | installed with shadcn | `Activity`, `AlertCircle`, `Settings2` icons |
| `shadcn/ui` components | `client/src/components/ui/` | CLI-managed | `Badge`, `Button`, `ScrollArea`, `Separator` (all already installed) |

**Confirmed installed shadcn components** (verified via `ls client/src/components/ui/`): `badge.tsx`, `button.tsx`, `card.tsx`, `scroll-area.tsx`, `separator.tsx`, `skeleton.tsx`, `tooltip.tsx`. [VERIFIED: filesystem]

---

## Package Legitimacy Audit

> No new packages are installed in Phase 2. All dependencies were audited in Phase 1. This section is intentionally minimal.

| Package | Status |
|---------|--------|
| All Phase 1 packages | Previously audited — no re-audit needed |

**Packages removed due to slopcheck:** none
**Packages flagged as suspicious:** none

---

## UptimeRobot API v2 — Verified Shape

### Endpoint

```
POST https://api.uptimerobot.com/v2/getMonitors
Content-Type: application/x-www-form-urlencoded
```

[CITED: https://uptimerobot.com/api/v2/ and https://uptimerobot.com/api/legacy/]

### Request Parameters (relevant to Phase 2)

| Parameter | Value | Notes |
|-----------|-------|-------|
| `api_key` | `string` | Required. Read from `secrets.json` via `loadSecrets()` server-side |
| `format` | `"json"` | Required for JSON response |
| `logs` | `"1"` | Enables the `logs` array in each monitor object |
| `logs_start_date` | ~~unix timestamp~~ | **PRO PLAN ONLY** — do NOT use on free plan |
| `logs_end_date` | ~~unix timestamp~~ | **PRO PLAN ONLY** — do NOT use on free plan |
| `log_types` | `"1-2"` | Optional: filter to only down (1) and up (2) events; omit 98/99 noise |

**Free plan workaround:** Send `logs=1` with no date params. The API returns all available logs (free plan retains 3 months). Filter server-side by `log.datetime > lastOpenedAtUnix`. [ASSUMED — behavior when `logs_limit` is omitted returns all; confirmed by swagger: "If empty, all logs are returned"; free-plan date filtering restriction confirmed by official swagger docs]

**Rate limit:** 10 requests/minute on free plan. HTTP 429 returned when exceeded. Response headers: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `Retry-After`. [CITED: https://uptimerobot.com/api/v2/]

### Response Shape

```typescript
// Top-level response
interface UptimeRobotResponse {
  stat: "ok" | "fail"
  error?: { type: string; message: string }
  pagination: { offset: number; limit: number; total: number }
  monitors: UptimeRobotMonitor[]
}

// Per-monitor object
interface UptimeRobotMonitor {
  id: number
  friendly_name: string
  url: string
  type: number           // monitor type (1=HTTP, 2=keyword, etc.) — NOT status
  status: number         // current status — see codes below
  interval: number       // check interval in seconds
  create_datetime: number // unix timestamp
  logs?: UptimeRobotLog[]
}

// Per-log entry (present when logs=1 in request)
interface UptimeRobotLog {
  type: number           // event type — see codes below
  datetime: number       // unix timestamp when this event started
  duration: number       // seconds this state lasted
  reason?: {
    code: string
    detail: string
  }
}
```

[CITED: https://uptimerobot.com/api/v2/ + https://raw.githubusercontent.com/jimleuk/uptimerobot-swagger/master/swagger.yaml]

### Monitor Status Codes

| Code | Meaning | Display |
|------|---------|---------|
| 0 | Paused | PAUSED badge, `--status-paused`, `opacity: 0.55` |
| 1 | Not checked yet | Treat as unknown — show `--status-unknown` |
| 2 | Up | UP badge, `--status-up` |
| 8 | Seems down | Treat as DOWN — DOWN badge, `--status-down` |
| 9 | Down | DOWN badge, `--status-down` |

[CITED: https://uptimerobot.com/api/v2/]

**Status mapping function (backend):**

```typescript
function toDisplayStatus(apiStatus: number): 'up' | 'down' | 'paused' | 'unknown' {
  if (apiStatus === 2) return 'up'
  if (apiStatus === 8 || apiStatus === 9) return 'down'
  if (apiStatus === 0) return 'paused'
  return 'unknown' // status 1 or unexpected
}
```

### Log Type Codes

| Code | Meaning | Use in Digest |
|------|---------|---------------|
| 1 | **Down event** | Outage start — `duration` = seconds the monitor was down |
| 2 | **Up / recovered** | Recovery — `duration` = seconds in up state before next event |
| 98 | Monitor started | Ignore in digest (infrastructure noise) |
| 99 | Monitor paused | Ignore in digest |

[CITED: https://uptimerobot.com/api/v2/ + https://raw.githubusercontent.com/jimleuk/uptimerobot-swagger/master/swagger.yaml]

**Duration field semantics (critical for digest):**
- For a **type=1 (down)** log entry: `duration` is the number of seconds the monitor was in the down state before recovering. This is what to display as "down 22 min".
- For a **type=2 (up)** log entry: `duration` is the seconds spent up before the next event. Not used in the digest.
- Logs are returned **newest-first** (descending by `datetime`). [ASSUMED — consistent with swagger "returned in descending order" note; confirms the filter-by-date approach works correctly by stopping early once logs are older than `lastOpenedAt`]

Example from official docs:
```json
{
  "logs": [
    {"type": 98, "datetime": 1462465202, "duration": 32},
    {"type": 1,  "datetime": 1462465234, "duration": 490140},
    {"type": 2,  "datetime": 1462955374, "duration": 85}
  ]
}
```
Reading this: monitor started at 1462465202, went down at 1462465234 (stayed down 490140s ≈ 5.7 days), recovered at 1462955374. [CITED: https://uptimerobot.com/api/v2/]

---

## Architecture Patterns

### System Architecture Diagram

```
Browser (React)
  │
  │  GET /api/uptime  (Vite proxy → Hono :4000)
  ▼
Hono Backend ──── in-memory cache (60s TTL, getOrFetch)
  │
  │  IF cache stale: POST https://api.uptimerobot.com/v2/getMonitors
  │                  api_key (from secrets.json, never browser)
  │                  logs=1, log_types=1-2
  ▼
UptimeRobot API v2
  │
  │  returns monitors[] + logs[]
  ▼
UptimeProvider.fetch()
  ├── maps status codes → 'up'/'down'/'paused'/'unknown'
  ├── computes digest: filter logs by datetime > lastOpenedAtUnix
  │     pair type=1 (down) with type=2 (recovery); flag ongoing if monitor still down
  │     sort entries: most-recent-first
  ├── sorts monitors: down → paused → up (within-group: preserve API order)
  └── returns UptimeData
  │
  │  PanelResponse<UptimeData> { data, lastFetchedAt, error }
  ▼
/api/uptime Hono route
  │
  │  JSON response
  ▼
useUptime() TanStack Query hook
  refetchInterval: 60_000
  staleTime: 55_000
  │
  │  { data, isLoading, isFetching, isError, error, refetch }
  ▼
UptimePanel React component
  ├── isLoading → UptimeSkeleton (Phase 1)
  ├── isError → Error state (AlertCircle + "Could not load UPTIME" + "Retry Connection")
  ├── !data?.monitors (no key) → Config state (Settings2 + "No API key configured")
  ├── data.monitors.length === 0 → Empty state (Activity + "No monitors found")
  └── data → Two-section layout:
        SINCE LAST OPEN section → digest entries or clean-state copy
        separator
        MONITORS section → ScrollArea → monitor rows
```

### Recommended Project Structure (Phase 2 additions)

```
server/
├── providers/
│   ├── types.ts               # Phase 1 — PanelProvider<T> + PanelResponse<T> (UNCHANGED)
│   └── uptime.ts              # NEW — UptimeProvider implements PanelProvider<UptimeData>
├── routes/
│   ├── load.ts                # Phase 1 (UNCHANGED)
│   ├── status.ts              # Phase 1 (UNCHANGED)
│   └── uptime.ts              # NEW — GET /uptime Hono route
└── app.ts                     # MODIFIED — add app.route('/api', uptimeRoute)

client/src/
├── lib/
│   └── api.ts                 # MODIFIED — add fetchUptime() + useUptime() hook
├── components/
│   └── panels/
│       ├── UptimePanel.tsx    # NEW — two-section panel component
│       ├── PanelShell.tsx     # MODIFIED — add onRefresh prop + isRefreshing prop
│       ├── PanelSkeletons.tsx # UNCHANGED
│       └── panel-registry.ts  # UNCHANGED
└── components/layout/
    └── DashboardGrid.tsx      # MODIFIED — render UptimePanel in 'uptime' slot
```

### Pattern 1: UptimeProvider Implements PanelProvider

```typescript
// server/providers/uptime.ts
import type { PanelProvider, PanelResponse } from './types.js'
import { loadSecrets } from '../config/loader.js'

export interface UptimeMonitor {
  id: number
  friendly_name: string
  url: string
  status: 'up' | 'down' | 'paused' | 'unknown'
}

export interface DigestEntry {
  monitorName: string
  type: 'recovered' | 'ongoing'
  // For 'recovered': duration seconds + recoveredAt unix timestamp
  durationSeconds?: number
  recoveredAt?: number
  // For 'ongoing': elapsed seconds since outage began
  elapsedSeconds?: number
  outageStartedAt?: number
  // Sort key: most-recent event first
  sortKey: number
}

export interface UptimeData {
  monitors: UptimeMonitor[]   // sorted: down → paused → up
  digest: DigestEntry[]       // sorted: most-recent-first
  lastOpenedAt: string | null // echoed from request for UI reference
}

export class UptimeProvider implements PanelProvider<UptimeData> {
  readonly id = 'uptime'
  lastFetchedAt: Date | null = null
  private cache: UptimeData | null = null

  async fetch(): Promise<UptimeData> {
    const secrets = loadSecrets()
    if (!secrets.uptimeRobotApiKey) {
      // Return sentinel that the route converts to config-state response
      return { monitors: [], digest: [], lastOpenedAt: null }
    }
    const body = new URLSearchParams({
      api_key: secrets.uptimeRobotApiKey,
      format: 'json',
      logs: '1',
      log_types: '1-2',  // only down + up events; skip 98/99 noise
    })
    const res = await fetch('https://api.uptimerobot.com/v2/getMonitors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    })
    if (!res.ok) throw new Error(`UptimeRobot error: ${res.status}`)
    const json = await res.json()
    if (json.stat !== 'ok') throw new Error(`UptimeRobot API error: ${json.error?.message}`)
    this.lastFetchedAt = new Date()
    this.cache = transformResponse(json, /* lastOpenedAt passed in */)
    return this.cache
  }

  async getOrFetch(maxAgeMs: number): Promise<UptimeData> {
    const now = Date.now()
    if (this.cache && this.lastFetchedAt && (now - this.lastFetchedAt.getTime()) < maxAgeMs) {
      return this.cache
    }
    return this.fetch()
  }
}
```

[ASSUMED — implementation sketch; exact TypeScript types may need refinement]

### Pattern 2: Hono Route Returns PanelResponse

```typescript
// server/routes/uptime.ts
import { Hono } from 'hono'
import { uptimeProvider } from '../providers/uptime.js'
import type { PanelResponse, UptimeData } from '../providers/types.js'

export const uptimeRoute = new Hono()

uptimeRoute.get('/uptime', async (c) => {
  // lastOpenedAt from query string — passed by the client from Zustand store
  const lastOpenedAt = c.req.query('lastOpenedAt') ?? null

  const response: PanelResponse<UptimeData> = {
    data: null,
    lastFetchedAt: null,
    error: null,
  }

  try {
    const data = await uptimeProvider.getOrFetch(60_000)
    response.data = { ...data, lastOpenedAt }  // inject lastOpenedAt into response
    response.lastFetchedAt = uptimeProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }

  return c.json(response)
})
```

[ASSUMED — sketch; route registers as app.route('/api', uptimeRoute) in server/app.ts]

### Pattern 3: TanStack Query useUptime Hook

```typescript
// client/src/lib/api.ts (addition)
import { useQuery } from '@tanstack/react-query'
import { useUIStore } from '@/store/ui-state'

export function useUptime() {
  const lastOpenedAt = useUIStore((s) => s.lastOpenedAt)

  return useQuery({
    queryKey: ['uptime', lastOpenedAt],
    queryFn: async () => {
      const params = lastOpenedAt
        ? `?lastOpenedAt=${encodeURIComponent(lastOpenedAt)}`
        : ''
      const res = await fetch(`/api/uptime${params}`)
      if (!res.ok) throw new Error(`Uptime fetch failed: ${res.status}`)
      return res.json()
    },
    refetchInterval: 60_000,    // poll every 60s (D-09)
    staleTime: 55_000,          // treat data as fresh for 55s to avoid double-fetch
  })
}
```

[ASSUMED — sketch]

### Pattern 4: PanelShell Extended for Live Panels

Phase 1's `PanelShell` has a refresh button but no `onRefresh` prop wiring and no `isFetching` prop for the spin state. Phase 2 must extend it:

```typescript
// PanelShell.tsx additions (extend existing props interface)
interface PanelShellProps {
  name: string
  Icon: LucideIcon
  refreshLabel?: string
  children: React.ReactNode
  isLoading?: boolean
  // NEW in Phase 2:
  isFetching?: boolean      // drives RefreshIcon spin during background refetch
  onRefresh?: () => void    // called when refresh button clicked (UX-03)
  lastFetchedAt?: string | null  // ISO string → "Updated Nm ago" caption
  statusDot?: 'up' | 'down' | 'paused' | 'unknown'  // drives caption dot color
}
```

[ASSUMED — approach; actual prop names are Claude's discretion per CONTEXT.md]

**Important:** The Phase 1 `PanelShell` has the refresh button as a static element. Phase 2 needs to wire `onClick` and add the spin animation. The `isLoading` prop already exists but `isFetching` (background refetch) is separate from `isLoading` (initial load). TanStack Query exposes both: `isLoading` (first load, no data yet) and `isFetching` (any in-flight request).

### Pattern 5: Digest Algorithm (Server-Side)

```typescript
// Inside UptimeProvider.fetch() — transformResponse()
function buildDigest(
  monitors: UptimeRobotMonitor[],
  lastOpenedAtUnix: number  // Math.floor(new Date(lastOpenedAt).getTime() / 1000)
): DigestEntry[] {
  const entries: DigestEntry[] = []
  const now = Math.floor(Date.now() / 1000)

  for (const monitor of monitors) {
    const logs = monitor.logs ?? []
    // logs are newest-first — iterate to find events since lastOpenedAt
    for (const log of logs) {
      // Stop early: all remaining logs are older than our window
      if (log.datetime < lastOpenedAtUnix) break

      if (log.type === 1) {
        // Down event within our window
        const recoveryTime = log.datetime + log.duration
        const isOngoing = recoveryTime > now || (monitor.status === 8 || monitor.status === 9)

        if (isOngoing) {
          entries.push({
            monitorName: monitor.friendly_name,
            type: 'ongoing',
            elapsedSeconds: now - log.datetime,
            outageStartedAt: log.datetime,
            sortKey: now, // ongoing = most recent possible
          })
        } else {
          entries.push({
            monitorName: monitor.friendly_name,
            type: 'recovered',
            durationSeconds: log.duration,
            recoveredAt: recoveryTime,
            sortKey: recoveryTime,
          })
        }
      }
      // type=2 (up) log entries are not added to digest — only down events matter
    }

    // Edge case D-04: monitor is currently down but outage started BEFORE lastOpenedAt
    // The log won't appear in the above loop (datetime < lastOpenedAtUnix), but the
    // monitor IS down right now. Must still surface it as "still down".
    const isCurrentlyDown = monitor.status === 8 || monitor.status === 9
    const alreadyAdded = entries.some(e => e.monitorName === monitor.friendly_name && e.type === 'ongoing')
    if (isCurrentlyDown && !alreadyAdded) {
      // Find the most recent down log to get outage start time
      const downLog = logs.find(l => l.type === 1)
      const outageStart = downLog?.datetime ?? now
      entries.push({
        monitorName: monitor.friendly_name,
        type: 'ongoing',
        elapsedSeconds: now - outageStart,
        outageStartedAt: outageStart,
        sortKey: now,
      })
    }
  }

  // Sort: most-recent-first (D-05)
  return entries.sort((a, b) => b.sortKey - a.sortKey)
}
```

[ASSUMED — algorithm sketch; edge cases need unit test coverage]

### Pattern 6: Duration Formatting (Shared Utility)

```typescript
// client/src/lib/format.ts (new utility file)

/** Format seconds into "N min" or "Nh Nm" per UI-SPEC Copywriting Contract */
export function formatDuration(seconds: number): string {
  const mins = Math.round(seconds / 60)
  if (mins < 60) return `${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return `${h}h ${m}m`
}

/** Format recovery time as 12-hour with no leading zero, no :00 if on the hour */
export function formatRecoveryTime(unixSeconds: number): string {
  const d = new Date(unixSeconds * 1000)
  const h = d.getHours()
  const m = d.getMinutes()
  const ampm = h >= 12 ? 'p' : 'a'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return m === 0 ? `${h12}${ampm}` : `${h12}:${String(m).padStart(2, '0')}${ampm}`
}

/** Format "Updated Nm ago" or "Updated just now" from ISO timestamp */
export function formatLastUpdated(isoString: string | null): string {
  if (!isoString) return 'Updated just now'
  const diffMs = Date.now() - new Date(isoString).getTime()
  const diffSecs = Math.floor(diffMs / 1000)
  if (diffSecs < 60) return 'Updated just now'
  const diffMins = Math.floor(diffSecs / 60)
  return `Updated ${diffMins}m ago`
}
```

[ASSUMED — implementation sketch]

### Anti-Patterns to Avoid

- **Calling UptimeRobot from the browser:** Every external API call goes through Hono. The `api_key` must never appear in any client-side code, environment variable, or network request from the browser. [VERIFIED: Phase 1 BFF contract / FND-02]
- **Using `logs_start_date`/`logs_end_date` on free plan:** These are Pro Plan only. Using them on a free account silently returns an error or empty logs. Use `logs=1` without date params and filter server-side. [CITED: https://raw.githubusercontent.com/jimleuk/uptimerobot-swagger/master/swagger.yaml]
- **Trusting `duration` on a type=2 log for outage length:** The `duration` on a type=2 (up) log is the up-time, not the downtime. Only type=1 log `duration` represents downtime. [CITED: https://uptimerobot.com/api/v2/]
- **Treating status 8 ("seems down") differently from status 9 ("down"):** For display purposes, both should show the red DOWN state. "Seems down" is a transient state during the confirmation window. [CITED: https://uptimerobot.com/api/v2/]
- **Conditionally unmounting PanelShell or UptimePanel on refetch:** Per Phase 1 Pitfall 4 / D-09, state changes (loading → data → loading) must be passed as props, not used as conditional render gates that would re-trigger entrance animations. [VERIFIED: Phase 1 implementation in DashboardGrid.tsx]
- **Using `isLoading` for the refresh opacity animation:** `isLoading` is only true on the first load (no data in cache). For subsequent refreshes, use `isFetching` to drive the opacity fade, while keeping the data visible. [ASSUMED — standard TanStack Query pattern]
- **Hard-coding the `lastOpenedAt` in the provider:** The `lastOpenedAt` comes from the frontend (Zustand store, populated from `/api/load`). The backend receives it as a query parameter, uses it to filter the digest, and echoes it back in the response. Do not re-read `state.json` from the uptime route — that would be a second read for data the client already has.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Response cache | Custom TTL cache class | `PanelProvider.getOrFetch(maxAgeMs)` | Phase 1 already defines this contract; `UptimeProvider` just implements it |
| Relative timestamps ("2m ago") | Date.now() arithmetic | `formatLastUpdated()` utility from `format.ts` | Shared across all panels; single place to get it right |
| Panel state machine | Manual state management | TanStack Query `{ isLoading, isFetching, isError, data }` | Handles initial load, background refresh, error, retry — all covered |
| Rate limit tracking | Request counter | `getOrFetch(60_000)` cache absorbs all polls | 1 actual API call per minute max, regardless of poll frequency |
| Error retry | Manual retry logic | TanStack Query retry + "Retry Connection" button calls `refetch()` | Zero custom retry code needed |
| Icon components | SVG from scratch | Lucide React (already installed) | `Activity`, `AlertCircle`, `Settings2` — all available |
| Status badge | Custom badge | shadcn `Badge` + inline style override | Already installed; variant override is 2 lines of CSS |

**Key insight:** The Phase 1 patterns cover almost every "infrastructure" concern. Phase 2's implementation work is mostly domain logic (digest algorithm, status code mapping) and UI composition.

---

## Common Pitfalls

### Pitfall 1: `logs_start_date` Pro-Only — Silently Returns No Logs or an Error

**What goes wrong:** Sending `logs_start_date` on a free-plan key produces either an error response or an empty logs array — making the digest permanently blank.
**Why it happens:** The official swagger docs mark this parameter "PRO" explicitly. The legacy docs confirm "works only for the Pro Plan as 24 hour+ logs are kept only in the Pro Plan."
**How to avoid:** Never send `logs_start_date`/`logs_end_date`. Send only `logs=1` (and optionally `log_types=1-2`). Filter client-side (server-side in the provider) by `log.datetime > lastOpenedAtUnix`. The free plan retains 3 months of logs, so all relevant events will be in the response.
**Warning signs:** Digest always shows "No outages since you last opened dailydash" even after known outages.

### Pitfall 2: `lastOpenedAt` Is a Client-Side Value, Not Re-Read From Disk

**What goes wrong:** The uptime route re-reads `state.json` to get `lastOpenedAt`, causing a subtle race: `/api/load` WRITES a new timestamp before the panel fetches, so the digest window is always "since right now" instead of "since last session."
**Why it happens:** Confusion between "the current session's lastOpenedAt" (already written by /api/load at app start) and "the previous session's lastOpenedAt" (what the digest needs).
**How to avoid:** Pass `lastOpenedAt` as a query parameter from the frontend to `/api/uptime`. The Zustand store has the correct value — it's set from the `/api/load` response which returns the **previous** session's timestamp. Never read `state.json` again in the uptime route.
**Warning signs:** Digest is always empty even though events occurred between the previous and current session.

### Pitfall 3: `duration` Field Semantics — Type=2 (Up) Duration Is Not Downtime

**What goes wrong:** When computing digest entry durations, the code accidentally reads the `duration` field from type=2 (recovery) log entries, which represents up-time, not the previous outage's length.
**Why it happens:** The API returns logs in reverse-chronological order. If you process a type=2 entry first, its `duration` field looks like a number but is irrelevant to outage length.
**How to avoid:** Only use `log.duration` from type=1 (down) entries. Pair each type=1 with its recovery by computing `log.datetime + log.duration` to get the recovery Unix timestamp. The type=2 entry confirms recovery but its `duration` is ignored.
**Warning signs:** Digest shows durations that are unrealistically long (days/weeks) for short outages.

### Pitfall 4: Ongoing Outage Missed When Outage Started Before `lastOpenedAt`

**What goes wrong:** The digest shows no entry for a monitor that is currently down, because the outage started before `lastOpenedAt` — so the type=1 log entry is filtered out by the date check.
**Why it happens:** The filter `log.datetime > lastOpenedAtUnix` correctly excludes old logs, but misses the case where the outage started in the previous session and is still ongoing.
**How to avoid:** D-04 locks this requirement. After building the digest from logs, check each monitor's current `status` field (8 or 9). If a monitor is currently down and has no "ongoing" entry in the digest, add one using the most recent type=1 log as the outage start time.
**Warning signs:** A monitor shows red in the live list but has no corresponding "still down" entry in the digest.

### Pitfall 5: `status 8` ("Seems Down") Not Treated as DOWN

**What goes wrong:** The status mapping function returns `'unknown'` or `'up'` for status 8, so a monitor in the "seems down" state doesn't appear red.
**Why it happens:** Status 8 is a transitional state ("currently doing confirmation checks"), not officially "confirmed down."
**How to avoid:** Map status 8 to `'down'` — it means something is wrong and the user must see it. The distinction between 8 and 9 is UptimeRobot's internal confirmation state, not meaningful to the user. Surface both as DOWN.
**Warning signs:** Monitor appears green or unknown during an actual outage.

### Pitfall 6: PanelShell `isLoading` vs `isFetching` Confusion

**What goes wrong:** Using `isLoading` to drive the content opacity transition during background refetches causes the skeleton to replace live data on every 60s poll.
**Why it happens:** In TanStack Query, `isLoading = isInitialLoading && isPending`. It is only true when there is no data at all. `isFetching` is true any time a request is in-flight (including background refetches).
**How to avoid:** Use `isLoading` to decide skeleton vs. content. Use `isFetching` (and `!isLoading`) to drive the 60% opacity fade while keeping live content visible. See UI-SPEC State 2.
**Warning signs:** Panel flickers to skeleton every 60 seconds.

### Pitfall 7: 429 Rate Limit Causes Repeated Errors Without Backoff

**What goes wrong:** A bug or misconfiguration causes multiple rapid fetches, hitting the 10 req/min limit. The route returns 429, which the frontend retries immediately, burning through the remaining quota.
**Why it happens:** TanStack Query's default retry policy retries failed queries 3 times with exponential backoff, but if many fetches happen simultaneously (e.g., during development with hot reloads), the cache can be bypassed.
**How to avoid:** The 60s `getOrFetch` cache is the primary guard. Additionally, check `X-RateLimit-Remaining` in the response headers and log a warning when it reaches 0. The Hono route should propagate a meaningful error message distinguishing 429 from other errors.
**Warning signs:** Console shows 429 responses; "last updated" timestamp stops advancing.

---

## Code Examples

### Complete `getMonitors` Request (Backend)

```typescript
// Source: https://uptimerobot.com/api/v2/
const body = new URLSearchParams({
  api_key: secrets.uptimeRobotApiKey!,
  format: 'json',
  logs: '1',
  log_types: '1-2',  // only down + up events; omit 98/99 noise
  // NOTE: Do NOT include logs_start_date or logs_end_date — Pro Plan only
})

const res = await fetch('https://api.uptimerobot.com/v2/getMonitors', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body,
})

if (!res.ok) {
  if (res.status === 429) throw new Error('UptimeRobot rate limit exceeded')
  throw new Error(`UptimeRobot HTTP error: ${res.status}`)
}

const json: UptimeRobotResponse = await res.json()
if (json.stat !== 'ok') {
  throw new Error(`UptimeRobot API error: ${json.error?.message ?? 'unknown'}`)
}
```

### Monitor Sort (Backend)

```typescript
// Source: D-06 — down → paused → up; within group preserve API order
const STATUS_PRIORITY: Record<string, number> = {
  down: 0,
  paused: 1,
  up: 2,
  unknown: 3,
}

const sorted = monitors
  .map((m, originalIndex) => ({ ...m, originalIndex }))
  .sort((a, b) => {
    const ap = STATUS_PRIORITY[a.status] ?? 3
    const bp = STATUS_PRIORITY[b.status] ?? 3
    if (ap !== bp) return ap - bp
    return a.originalIndex - b.originalIndex  // stable within-group order
  })
```

### Server Test Pattern (from Phase 1 load.test.ts)

```typescript
// Pattern established in Phase 1 — use for uptime provider tests
beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-uptime-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempDir
  vi.resetModules()
})

afterEach(() => {
  delete process.env.DAILYDASH_CONFIG_DIR
  rmSync(tempDir, { recursive: true, force: true })
  vi.resetModules()
})

// Mock fetch for UptimeRobot API calls in tests
// Use vi.stubGlobal('fetch', vi.fn()) per test
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| UptimeRobot API v1 (deprecated) | API v2 (current) + v3 (new) | v3 announced 2024 | v2 is still supported and the standard for existing integrations; v3 uses bearer tokens + REST but is not yet widely adopted in OSS clients |
| `keytar` for OS keychain | `keyring-node` (100% compatible NAPI successor) | keytar archived 2023 | Already adopted in Phase 1 via CLAUDE.md; no impact on Phase 2 |
| TanStack Query v4 | TanStack Query v5 | 2023 | `isLoading` semantic changed in v5: `isLoading = isPending && isFetching`. In v4, `isLoading` was true during any fetch. In v5, `isLoading` is only true during the initial load (no data yet). This distinction matters for the isFetching vs isLoading pattern above. |

**Deprecated/outdated:**
- UptimeRobot API v1: Retired June 2017. Use v2.
- `keytar`: Archived, replaced by `keyring-node`.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Free plan: `logs=1` with no date params returns all logs (not just 24h); `logs_limit` defaults to 0 = "all logs" | UptimeRobot API — free plan workaround | Digest would be empty if logs are truncated to a short window. Mitigation: test against a real key before relying on this assumption. |
| A2 | Logs are returned newest-first (descending) by `datetime` | Digest Algorithm (Pattern 5) | If logs are oldest-first, the early-exit optimization (`break` when `datetime < lastOpenedAt`) would fail — would need to scan the entire array instead. Algorithm still produces correct results without the break; just slower. |
| A3 | `log.duration` on a type=1 (down) entry = seconds the monitor was in the down state | Common Pitfalls #3 | If duration means something else (e.g., "duration until next check"), all outage durations would be wrong. The official API example is consistent with "downtime duration" interpretation. |
| A4 | `UptimeProvider` is a singleton instantiated once in the server module (not per-request) | Architecture (pattern 2) | If the provider is re-instantiated per request, the in-memory cache is lost. Must export a single instance: `export const uptimeProvider = new UptimeProvider()` |
| A5 | Sending `log_types=1-2` in the request correctly filters to only down/up events | UptimeRobot API — Request Parameters | If the API ignores this filter, the response includes 98/99 events; the digest algorithm must filter them by type explicitly (which it already does — defense in depth) |

---

## Open Questions

1. **Does UptimeRobot v2 return logs for 3 months on free plan without `logs_start_date`?**
   - What we know: `logs_start_date`/`logs_end_date` are Pro only. Free plan data retention is 3 months. Swagger says `logs_limit=0` (empty) = "all logs returned."
   - What's unclear: Whether "all logs" on free plan means 3 months or is also capped at 24h in the API (separate from the UI data retention).
   - Recommendation: Treat as ASSUMED (A1). The digest only needs events from the last session (typically < 24h), so even if there's a 24h log API window, the feature works correctly for the typical use case (dailydash opened daily). If the user hasn't opened dailydash in over 24h, some events may be missed. Accept this limitation as a v1 edge case — document it in a code comment.

2. **Should `lastOpenedAt` be a query param or embedded in the request body?**
   - What we know: Hono routes accept both. GET with query params is idiomatic for read-only endpoints.
   - What's unclear: Whether including it in the query key of `useUptime` causes excessive refetches if `lastOpenedAt` changes (it should only change once per session).
   - Recommendation: Use query param `?lastOpenedAt=`. In `useQuery`, include it in `queryKey` so the cache is keyed correctly. Since `lastOpenedAt` only changes on app reload (new session), this won't cause extra refetches.

3. **Does the `PanelShell` need breaking changes for live panels, or can it be extended additively?**
   - What we know: Phase 1 `PanelShell` has no `onRefresh`, no `isFetching`, hardcoded "Updated just now" caption, and hardcoded `--status-unknown` dot.
   - What's unclear: Whether other Phase 1 panels (which still show placeholders) break if new props are added.
   - Recommendation: Extend `PanelShell` additively with optional props (`onRefresh?: () => void`, `isFetching?: boolean`, `lastFetchedAt?: string | null`, `statusDot?: 'up' | 'down' | 'paused' | 'unknown'`). Existing panels pass nothing; `PanelShell` falls back to the Phase 1 defaults. No breaking changes.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|-------------|-----------|---------|---------|
| Node.js | Hono backend, `fetch` global | ✓ | v25.8.1 | — |
| Vitest | Test suite | ✓ | 4.1.8 | — |
| UptimeRobot API key | `UptimeProvider.fetch()` | ✗ (user must configure) | — | Config/empty state rendered; no crash |
| `https://api.uptimerobot.com/v2/getMonitors` | `UptimeProvider.fetch()` | ✓ (public API) | v2 | Provider returns error → error state in panel |

**Missing with no fallback:** None that block implementation. UptimeRobot API key absence is handled by the config/empty state (D-10).

---

## Validation Architecture

> `nyquist_validation: true` in `.planning/config.json` — section required.

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.8 |
| Config file | `vitest.config.ts` (root) |
| Quick run command | `npm test -- --reporter=verbose` |
| Full suite command | `npm test` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| UP-01 | Monitor status codes map correctly to 'up'/'down'/'paused'/'unknown' | unit | `npm test -- --reporter=verbose server/providers/uptime.test.ts` | ❌ Wave 0 |
| UP-01 | Monitor sort order: down → paused → up within groups | unit | `npm test -- --reporter=verbose server/providers/uptime.test.ts` | ❌ Wave 0 |
| UP-02 | Digest: type=1 logs after `lastOpenedAt` produce DigestEntry with correct duration | unit | `npm test -- --reporter=verbose server/providers/uptime.test.ts` | ❌ Wave 0 |
| UP-02 | Digest: ongoing outage (monitor status 8/9, outage started before lastOpenedAt) produces "ongoing" entry | unit | `npm test -- --reporter=verbose server/providers/uptime.test.ts` | ❌ Wave 0 |
| UP-02 | Digest: clean session (no type=1 logs since lastOpenedAt, no current down) returns empty digest | unit | `npm test -- --reporter=verbose server/providers/uptime.test.ts` | ❌ Wave 0 |
| UP-02 | Digest entries are sorted most-recent-first | unit | `npm test -- --reporter=verbose server/providers/uptime.test.ts` | ❌ Wave 0 |
| UP-03 | `getOrFetch(60_000)` returns cached data within 60s; calls API once, not twice | unit | `npm test -- --reporter=verbose server/providers/uptime.test.ts` | ❌ Wave 0 |
| UP-03 | `getOrFetch(60_000)` calls API again after 60s | unit | `npm test -- --reporter=verbose server/providers/uptime.test.ts` | ❌ Wave 0 |
| UP-03 | `/api/uptime` route returns `PanelResponse` envelope with `data`, `lastFetchedAt`, `error` | integration | `npm test -- --reporter=verbose server/routes/uptime.test.ts` | ❌ Wave 0 |
| UP-03 | `/api/uptime` returns config state when `uptimeRobotApiKey` is absent from secrets | integration | `npm test -- --reporter=verbose server/routes/uptime.test.ts` | ❌ Wave 0 |
| UX-01 | `UptimePanel` renders `UptimeSkeleton` when `isLoading=true` | unit (jsdom) | `npm test -- --reporter=verbose client/src/components/panels/UptimePanel.test.tsx` | ❌ Wave 0 |
| UX-01 | `UptimePanel` renders error state when `isError=true` | unit (jsdom) | `npm test -- --reporter=verbose client/src/components/panels/UptimePanel.test.tsx` | ❌ Wave 0 |
| UX-01 | `UptimePanel` renders config state when `data.monitors` is empty and no key | unit (jsdom) | `npm test -- --reporter=verbose client/src/components/panels/UptimePanel.test.tsx` | ❌ Wave 0 |
| UX-02 | `formatLastUpdated` returns "Updated just now" for timestamps < 60s ago | unit | `npm test -- --reporter=verbose client/src/lib/format.test.ts` | ❌ Wave 0 |
| UX-02 | `formatLastUpdated` returns "Updated Nm ago" for N minutes | unit | `npm test -- --reporter=verbose client/src/lib/format.test.ts` | ❌ Wave 0 |
| UX-03 | Refresh button click calls `refetch()` | unit (jsdom) | `npm test -- --reporter=verbose client/src/components/panels/UptimePanel.test.tsx` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `npm test -- --reporter=verbose server/providers/uptime.test.ts` (or the specific test file for that task)
- **Per wave merge:** `npm test` (full suite — all 23 existing + new tests green)
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps

- [ ] `server/providers/uptime.test.ts` — covers UP-01, UP-02, UP-03 provider-level behaviors
- [ ] `server/routes/uptime.test.ts` — covers UP-03 route-level; follows `load.test.ts` pattern with `DAILYDASH_CONFIG_DIR` + `vi.stubGlobal('fetch', ...)` for mocking UptimeRobot API
- [ ] `client/src/components/panels/UptimePanel.test.tsx` — covers UX-01, UX-03 panel states
- [ ] `client/src/lib/format.test.ts` — covers UX-02 timestamp formatting + duration/time formatting utilities

---

## Security Domain

> `security_enforcement` not explicitly set to false — section required.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No | No user auth in Phase 2; API key is not user auth |
| V3 Session Management | No | No session tokens |
| V4 Access Control | No | Single-user local tool |
| V5 Input Validation | Yes | `lastOpenedAt` query param must be validated as ISO 8601 datetime before use as a Unix timestamp; invalid value → treat as null (no digest filtering) |
| V6 Cryptography | No | API key stored in `secrets.json` (local file); no encryption layer in Phase 2 |

### Known Threat Patterns for This Phase

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| API key in browser | Info Disclosure | BFF pattern — key stays in `server/config/loader.ts`; never in response JSON, URL, or client code |
| `lastOpenedAt` query param injection | Tampering | Validate with `new Date(param).getTime()` — returns `NaN` for invalid strings; fall back to null (empty digest) |
| UptimeRobot API key in error messages | Info Disclosure | Never include the key value in error response strings; only log it server-side at DEBUG level |
| 429 response flood from retry storms | DoS | 60s cache prevents retry storms; TanStack Query exponential backoff handles remaining retries |

---

## Sources

### Primary (HIGH confidence)
- `https://uptimerobot.com/api/v2/` — Official legacy v2 docs; endpoint URL, parameters, status codes, rate limits. Verified via WebFetch.
- `https://raw.githubusercontent.com/jimleuk/uptimerobot-swagger/master/swagger.yaml` — Unofficial but highly detailed OpenAPI 3.0 spec; log type codes, `logs_start_date` Pro restriction, `logs_limit` default behavior. Verified via WebFetch.
- `server/providers/types.ts` (Phase 1 codebase) — `PanelProvider<TData>`, `PanelResponse<TData>` — exact contract verified via Read.
- `server/config/loader.ts` (Phase 1 codebase) — `loadSecrets()`, `CONFIG_PATH`, `DAILYDASH_CONFIG_DIR` override pattern — verified via Read.
- `server/routes/load.test.ts` (Phase 1 codebase) — test pattern for Hono routes with temp dir override + `vi.resetModules()` — verified via Read.

### Secondary (MEDIUM confidence)
- `https://help.uptimerobot.com/en/articles/11360873-what-is-uptimerobot-data-retention-and-how-does-it-work-in-different-plans` — Data retention: free plan = 3 months. Verified via WebFetch.
- UptimeRobot official JSON example (duration field): `{"type": 1, "datetime": 1462465234, "duration": 490140}` — duration = seconds in down state. Cited from official v2 docs example.
- Phase 1 Summary files (`01-03-SUMMARY.md`) — `PanelMotionWrapper` pattern, `isLoading` prop pattern, dedupe config — verified via Read.

### Tertiary (LOW confidence)
- GitHub discussion gethomepage/homepage #6080 — duration field interpretation as seconds of downtime (corroborates official example interpretation).
- `dev.to/r0tten0x/uptimerobot-free-plan-in-2026-the-limits-thatll-actually-bite-you` — confirms 10 req/min free limit; no new contradictions with official docs.

---

## Metadata

**Confidence breakdown:**
- UptimeRobot API shape: MEDIUM-HIGH — endpoint URL, status codes, log type codes all verified from official v2 docs and swagger; `duration` field interpretation is MEDIUM (consistent with example + community corroboration but not formally documented)
- `logs_start_date` Pro restriction: HIGH — explicitly documented in official swagger as "PRO"
- Free-plan log behavior (all logs returned without date filter): ASSUMED — official docs don't explicitly state this for free; inferred from swagger `logs_limit` default + 3-month retention
- Phase 1 patterns: HIGH — verified directly from codebase
- Digest algorithm: ASSUMED — correct implementation following from verified API shape; needs unit test coverage
- Architecture: HIGH — follows Phase 1 established patterns exactly

**Research date:** 2026-06-13
**Valid until:** 2026-07-13 for UptimeRobot API shape (stable v2 API); 2026-08-13 for Phase 1 patterns (no planned changes)
