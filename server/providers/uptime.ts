import type { PanelProvider } from './types.js'
import { loadSecrets } from '../config/loader.js'

// ─── Public types (consumed by route + client hook shape) ────────────────────

export interface UptimeMonitor {
  id: number
  friendly_name: string
  url: string
  status: 'up' | 'down' | 'paused' | 'unknown'
}

export interface DigestEntry {
  monitorName: string
  type: 'recovered' | 'ongoing'
  // For 'recovered':
  durationSeconds?: number
  recoveredAt?: number
  // For 'ongoing':
  elapsedSeconds?: number
  outageStartedAt?: number
  // Sort key for most-recent-first ordering (D-05)
  sortKey: number
}

export interface UptimeData {
  monitors: UptimeMonitor[]   // sorted: down → paused → up (D-06)
  digest: DigestEntry[]       // sorted: most-recent-first (D-05)
  lastOpenedAt: string | null // echoed from request for UI reference
  configured: boolean         // true = key present; false = no key configured (CR-02)
}

// ─── Internal UptimeRobot API types ──────────────────────────────────────────

interface UptimeRobotLog {
  type: number      // 1=down, 2=up, 98=started, 99=paused
  datetime: number  // unix timestamp when event started
  duration: number  // seconds in this state (only type=1 duration = downtime)
}

interface UptimeRobotMonitor {
  id: number
  friendly_name: string
  url: string
  status: number
  logs?: UptimeRobotLog[]
}

interface UptimeRobotResponse {
  stat: 'ok' | 'fail'
  error?: { type?: string; message?: string }
  pagination?: { offset: number; limit: number; total: number }
  monitors: UptimeRobotMonitor[]
}

// ─── Status mapping (RESEARCH.md § Monitor Status Codes) ─────────────────────

function toDisplayStatus(apiStatus: number): 'up' | 'down' | 'paused' | 'unknown' {
  if (apiStatus === 2) return 'up'
  // Status 8 ("seems down") MUST map to down — same user-facing meaning as 9 (Pitfall 5)
  if (apiStatus === 8 || apiStatus === 9) return 'down'
  if (apiStatus === 0) return 'paused'
  // Status 1 ("not checked yet") and any other value → unknown
  return 'unknown'
}

// ─── Monitor sort (D-06: down → paused → up; within-group preserve API order) ─

const STATUS_PRIORITY: Record<string, number> = {
  down: 0,
  paused: 1,
  up: 2,
  unknown: 3,
}

function sortMonitors(monitors: UptimeMonitor[]): UptimeMonitor[] {
  return monitors
    .map((m, originalIndex) => ({ m, originalIndex }))
    .sort((a, b) => {
      const ap = STATUS_PRIORITY[a.m.status] ?? 3
      const bp = STATUS_PRIORITY[b.m.status] ?? 3
      if (ap !== bp) return ap - bp
      // Stable within-group: preserve original API order
      return a.originalIndex - b.originalIndex
    })
    .map(({ m }) => m)
}

// ─── Digest algorithm (RESEARCH.md Pattern 5 buildDigest) ────────────────────
//
// Free-plan safety: never use logs_start_date/logs_end_date (Pro-only).
// Receive all available logs and filter server-side by datetime > lastOpenedAtUnix.
// Logs are newest-first (descending by datetime) — break early when below window.
//
// D-04 edge case: a monitor currently down (status 8/9) whose outage started BEFORE
// lastOpenedAt will have no type=1 log within the window. After processing all in-window
// logs, check each monitor's live status and synthesize an "ongoing" entry if needed.

function buildDigest(
  rawMonitors: UptimeRobotMonitor[],
  lastOpenedAt: string | null,
): DigestEntry[] {
  const now = Math.floor(Date.now() / 1000)
  const lastOpenedAtUnix = lastOpenedAt
    ? Math.floor(new Date(lastOpenedAt).getTime() / 1000)
    : 0 // if null, use epoch — include all logs

  const entries: DigestEntry[] = []

  for (const monitor of rawMonitors) {
    const logs = monitor.logs ?? []
    let hasOngoingEntry = false

    // logs are newest-first — iterate to find events since lastOpenedAt
    for (const log of logs) {
      // Early exit: all remaining logs are older than our window
      if (log.datetime < lastOpenedAtUnix) break

      // Only type=1 (down) logs contribute to the digest
      // Never use type=2 duration — that represents up-time, not downtime (Pitfall 3)
      if (log.type === 1) {
        const recoveryTime = log.datetime + log.duration
        // Ongoing if: recovery time is still in the future, OR monitor is currently down
        const isOngoing = recoveryTime > now || monitor.status === 8 || monitor.status === 9

        if (isOngoing) {
          entries.push({
            monitorName: monitor.friendly_name,
            type: 'ongoing',
            // WR-03: clamp to 0 to prevent negative elapsed under clock skew
            elapsedSeconds: Math.max(0, now - log.datetime),
            outageStartedAt: log.datetime,
            sortKey: now, // ongoing = most recent possible
          })
          hasOngoingEntry = true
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
      // type=2 (up) log entries are intentionally skipped — only down events matter
    }

    // D-04: monitor is currently down but outage started BEFORE lastOpenedAt
    // The type=1 log was filtered by the early-break, but the monitor IS down now.
    // Must still surface it as "still down".
    const isCurrentlyDown = monitor.status === 8 || monitor.status === 9
    if (isCurrentlyDown && !hasOngoingEntry) {
      // Find the most recent type=1 log to get the outage start time
      const downLog = logs.find((l) => l.type === 1)
      const outageStart = downLog?.datetime ?? now
      entries.push({
        monitorName: monitor.friendly_name,
        type: 'ongoing',
        // WR-03: clamp to 0 to prevent negative elapsed under clock skew
        elapsedSeconds: Math.max(0, now - outageStart),
        outageStartedAt: outageStart,
        sortKey: now,
      })
    }
  }

  // Sort: most-recent-first (D-05)
  return entries.sort((a, b) => b.sortKey - a.sortKey)
}

// ─── UptimeProvider ───────────────────────────────────────────────────────────

export class UptimeProvider implements PanelProvider<UptimeData> {
  readonly id = 'uptime'
  lastFetchedAt: Date | null = null

  // CR-01 ROBUST FIX: cache the raw UptimeRobot monitors (and mapped monitors)
  // separately from the digest. The digest is recomputed per-request using the
  // requested lastOpenedAt so it can never be served stale against the wrong window.
  // The 60s TTL still applies to the expensive UptimeRobot API call.
  private cachedRawMonitors: UptimeRobotMonitor[] | null = null
  private cachedSortedMonitors: UptimeMonitor[] | null = null

  /**
   * Fetch fresh data from UptimeRobot.
   *
   * @param lastOpenedAt - ISO 8601 string (from the route query param); used to
   *   filter digest entries to events since the last session. Pass null to get
   *   all logs.
   *
   * Returns configured:false sentinel { monitors:[], digest:[], lastOpenedAt:null,
   * configured:false } if no uptimeRobotApiKey is configured — does NOT call the
   * UptimeRobot API.
   */
  async fetch(lastOpenedAt: string | null = null): Promise<UptimeData> {
    const secrets = loadSecrets()

    if (!secrets.uptimeRobotApiKey) {
      // CR-02: Config state (D-10) — carry configured:false so client can show ConfigBlock
      return { monitors: [], digest: [], lastOpenedAt: null, configured: false }
    }

    const body = new URLSearchParams({
      api_key: secrets.uptimeRobotApiKey,
      format: 'json',
      logs: '1',
      log_types: '1-2', // down + up events only; skip 98/99 noise
      // NEVER include logs_start_date or logs_end_date — Pro Plan only (Pitfall 1)
    })

    const res = await fetch('https://api.uptimerobot.com/v2/getMonitors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    })

    if (!res.ok) {
      // T-02-04: Distinguish 429 to allow appropriate error handling upstream
      if (res.status === 429) throw new Error('UptimeRobot rate limit exceeded')
      // T-02-02: Never interpolate the api key into error strings
      throw new Error(`UptimeRobot HTTP error: ${res.status}`)
    }

    const json = (await res.json()) as UptimeRobotResponse

    if (json.stat !== 'ok') {
      // Use only the API's own error message — never the key (T-02-02)
      throw new Error(`UptimeRobot API error: ${json.error?.message ?? 'unknown'}`)
    }

    // Map status codes and sort monitors (D-06)
    const mappedMonitors: UptimeMonitor[] = json.monitors.map((m) => ({
      id: m.id,
      friendly_name: m.friendly_name,
      url: m.url,
      status: toDisplayStatus(m.status),
    }))
    const sortedMonitors = sortMonitors(mappedMonitors)

    // Update raw monitor cache and timestamp on success (CR-01 ROBUST FIX)
    this.lastFetchedAt = new Date()
    this.cachedRawMonitors = json.monitors
    this.cachedSortedMonitors = sortedMonitors

    // Build digest for this specific lastOpenedAt (UP-02)
    const digest = buildDigest(json.monitors, lastOpenedAt)

    return {
      monitors: sortedMonitors,
      digest,
      lastOpenedAt,
      configured: true,
    }
  }

  /**
   * Return cached data if still fresh (within maxAgeMs), else call fetch().
   * This is the method panel routes use — never call fetch() directly.
   *
   * CR-01 ROBUST FIX: when the raw monitor cache is still fresh, recompute
   * buildDigest() from the cached raw monitors using the requested lastOpenedAt.
   * This ensures the digest always reflects the correct window even when two
   * requests arrive within the same 60s TTL with different lastOpenedAt values.
   * Rate-limit safety is preserved: the UptimeRobot API is called at most once
   * per 60s window regardless of how many different lastOpenedAt values arrive.
   *
   * @param maxAgeMs - TTL in milliseconds (use 60_000 for the 60s cache)
   * @param lastOpenedAt - ISO 8601 string passed through to fetch() for digest filtering
   */
  async getOrFetch(maxAgeMs: number, lastOpenedAt: string | null = null): Promise<UptimeData> {
    const now = Date.now()
    if (
      this.cachedRawMonitors !== null &&
      this.cachedSortedMonitors !== null &&
      this.lastFetchedAt !== null &&
      now - this.lastFetchedAt.getTime() < maxAgeMs
    ) {
      // Cache hit: recompute digest for the requested window (never stale)
      const digest = buildDigest(this.cachedRawMonitors, lastOpenedAt)
      return {
        monitors: this.cachedSortedMonitors,
        digest,
        lastOpenedAt,
        configured: true,
      }
    }
    return this.fetch(lastOpenedAt)
  }
}

// A4: Singleton export — never re-instantiate per request or the in-memory cache is lost
export const uptimeProvider = new UptimeProvider()
