/**
 * server/providers/calendar.ts — CalendarProvider: PanelProvider<CalendarData>
 *
 * Fetches today's events from Google Calendar.
 * "Today" = local midnight-to-midnight (D-09).
 *
 * Auth short-circuit: if !isAuthenticated(), returns authenticated:false
 * without making any Calendar API call — the panel renders a Connect state.
 *
 * Ordering (D-09):
 *   - Declined events filtered out (attendees[self].responseStatus === 'declined')
 *   - All-day events (start.date && !start.dateTime) pinned first
 *   - Timed events in chronological order (singleEvents:true + orderBy:'startTime')
 *
 * Auth error classification (Pattern 7, Pitfall 10):
 *   invalid_grant / 'Token has been expired' / status 401 → throw Error('AUTH_ERROR')
 *   Other errors → rethrow original message
 *
 * Security:
 *   T-04-22: BFF pattern — calendar calls server-side only; no tokens in response.
 *   T-04-23: Never log event titles/attendees; error paths log error type only.
 *   T-04-24: AUTH_ERROR classification so panel shows Reconnect, not generic retry.
 */
import { google } from 'googleapis'
import type { PanelProvider } from './types.js'
import { getOAuth2Client, isAuthenticated } from '../auth/oauth.js'
import { loadConfig } from '../config/loader.js'

/**
 * WR-06: Compute a window [timeMin, timeMax) starting at the local "today" midnight
 * and ending `horizonDays` calendar days later, as RFC3339 strings anchored in the
 * given IANA timezone. Google Calendar interprets all-day-event boundaries in the
 * calendar's own timezone, so for a user whose calendar timezone differs from the
 * server's process-local timezone an all-day event can otherwise land on the wrong
 * day. When `timeZone` is undefined we reproduce the prior server-local behavior.
 *
 * @param now       Reference instant (typically `new Date()`)
 * @param timeZone  IANA tz identifier, or undefined for server-local behavior
 * @param horizonDays Number of days the window spans (1 = today-only, 14 = two weeks)
 */
export function computeWindow(
  now: Date,
  timeZone: string | undefined,
  horizonDays: number,
): { timeMin: string; timeMax: string; timeZone: string | undefined } {
  if (!timeZone) {
    // Prior behavior: server-local start-of-today → +horizonDays midnight.
    const timeMin = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
    const timeMax = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + horizonDays,
    ).toISOString()
    return { timeMin, timeMax, timeZone: undefined }
  }

  // Determine the calendar-local Y/M/D for `now` in the target timezone.
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  const ymd = `${get('year')}-${get('month')}-${get('day')}`

  // Offset of the target timezone at `now`, formatted as ±HH:MM for an RFC3339 string.
  const offset = timezoneOffsetString(now, timeZone)

  const timeMin = `${ymd}T00:00:00${offset}`

  // timeMax = start of the day `horizonDays` later in the same timezone.
  // Derive by stepping forward `horizonDays` UTC days from midnight today, then
  // reading back the local date in the target timezone (mirrors the nextDay logic
  // from the original computeTodayWindow). We step by UTC days to avoid DST
  // ambiguity in wall-clock arithmetic.
  const horizonDay = new Date(`${ymd}T00:00:00${offset}`)
  horizonDay.setUTCDate(horizonDay.getUTCDate() + horizonDays)
  const horizonParts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(horizonDay)
  const horizonGet = (type: string) => horizonParts.find((p) => p.type === type)?.value ?? ''
  const horizonYmd = `${horizonGet('year')}-${horizonGet('month')}-${horizonGet('day')}`
  const horizonOffset = timezoneOffsetString(horizonDay, timeZone)
  const timeMax = `${horizonYmd}T00:00:00${horizonOffset}`

  return { timeMin, timeMax, timeZone }
}

/**
 * Thin wrapper kept for backward compatibility so existing WR-06 tests continue to
 * pass unchanged. Delegates to computeWindow with horizonDays=1 (today only).
 */
export function computeTodayWindow(
  now: Date,
  timeZone: string | undefined,
): { timeMin: string; timeMax: string; timeZone: string | undefined } {
  return computeWindow(now, timeZone, 1)
}

/** Returns the timezone's UTC offset at `date` formatted as `+HH:MM` / `-HH:MM`. */
function timezoneOffsetString(date: Date, timeZone: string): string {
  // Compute offset by comparing the same instant rendered in the target tz vs UTC.
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
  const parts = dtf.formatToParts(date)
  const map: Record<string, number> = {}
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value)
  }
  // Hour can come back as 24 for midnight in some engines; normalize to 0.
  const hour = map.hour === 24 ? 0 : map.hour
  const asUTC = Date.UTC(map.year, map.month - 1, map.day, hour, map.minute, map.second)
  const offsetMinutes = Math.round((asUTC - date.getTime()) / 60000)
  const sign = offsetMinutes >= 0 ? '+' : '-'
  const abs = Math.abs(offsetMinutes)
  const hh = String(Math.floor(abs / 60)).padStart(2, '0')
  const mm = String(abs % 60).padStart(2, '0')
  return `${sign}${hh}:${mm}`
}

// ─── Public types ─────────────────────────────────────────────────────────────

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

export interface CalendarData {
  /** all-day events first, then timed events chronologically; declined filtered */
  events: CalendarEvent[]
  /** false → panel renders Connect state (D-01); true → panel renders data */
  authenticated: boolean
}

// ─── CalendarProvider ─────────────────────────────────────────────────────────

export class CalendarProvider implements PanelProvider<CalendarData> {
  readonly id = 'calendar'
  lastFetchedAt: Date | null = null
  private cachedData: CalendarData | null = null

  /**
   * Fetch today's events PLUS the soonest upcoming events within a 14-day horizon.
   *
   * Short-circuits to { events: [], authenticated: false } when
   * isAuthenticated() is false — no Calendar API call is made.
   *
   * When authenticated:
   *  1. Compute timeMin/timeMax spanning today + 14 days (computeWindow, horizonDays=14)
   *  2. events.list with singleEvents:true + orderBy:'startTime' (Pitfall 5)
   *  3. Filter declined events (attendees[self].responseStatus === 'declined')
   *  4. Separate all-day from timed; all-day pinned first globally (D-09)
   *  5. Apply upcoming cap: ALL today events retained; upcoming (after today)
   *     capped at the soonest 10 by start time.
   *     Cap rationale: never empty when anything is scheduled in the horizon,
   *     never unbounded. 10 upcoming covers a typical week's glance at once.
   *  6. Return flat ordered+filtered+capped list (client groups by day)
   */
  async fetch(): Promise<CalendarData> {
    // Short-circuit pre-auth — drives Connect state (D-01)
    if (!isAuthenticated()) {
      return { events: [], authenticated: false }
    }

    try {
      const auth = await getOAuth2Client()
      const calendar = google.calendar({ version: 'v3', auth })

      // Read calendarIds from config (default to ['primary'] if empty)
      const config = loadConfig()
      const calendarIds =
        config.calendarIds && config.calendarIds.length > 0
          ? config.calendarIds
          : ['primary']

      // Compute the multi-day horizon window. WR-06: anchor timeMin in the configured
      // calendar timezone so all-day events land on the correct day regardless of the
      // server's process-local timezone; fall back to server-local otherwise.
      const now = new Date()
      const { timeMin, timeMax, timeZone } = computeWindow(now, config.calendarTimeZone, 14)

      // Derive the local "today" date key (YYYY-MM-DD) in the same timezone used for
      // the window — needed for the upcoming cap partitioning below.
      const todayKey = (() => {
        if (!config.calendarTimeZone) {
          // Server-local date
          const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        }
        const parts = new Intl.DateTimeFormat('en-CA', {
          timeZone: config.calendarTimeZone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).formatToParts(now)
        const g = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
        return `${g('year')}-${g('month')}-${g('day')}`
      })()

      // Fetch from all configured calendars and merge
      const allItems: CalendarEvent[] = []

      for (const calendarId of calendarIds) {
        const res = await calendar.events.list({
          calendarId,
          timeMin,
          timeMax,
          // WR-06: tell Calendar which timezone to interpret all-day boundaries in.
          ...(timeZone ? { timeZone } : {}),
          singleEvents: true,   // required for orderBy startTime (Pitfall 5)
          orderBy: 'startTime', // chronological timed events
          showDeleted: false,
        })

        const items = res.data.items ?? []

        // Filter declined events (D-09)
        const accepted = items.filter((event) => {
          const selfAttendee = (event.attendees ?? []).find((a) => a.self)
          return selfAttendee?.responseStatus !== 'declined'
        })

        // Detect all-day vs timed, map to CalendarEvent
        accepted.forEach((event, index) => {
          const isAllDay = Boolean(event.start?.date && !event.start?.dateTime)
          allItems.push({
            // WR-07: This id becomes the React `key` in CalendarPanel. A random fallback
            // (Math.random()) was recomputed on every 10-min refetch, forcing React to
            // unmount/remount the same logical event each poll (entrance-replay + lost
            // row state). Derive a deterministic key from stable event fields, falling
            // back to the calendar id + array index so the key is stable across refetches.
            id:
              event.id ??
              `${calendarId}-${event.start?.dateTime ?? event.start?.date ?? ''}-${
                event.summary ?? ''
              }-${index}`,
            title: event.summary ?? '(No title)',
            startDateTime: event.start?.dateTime ?? null,
            startDate: event.start?.date ?? null,
            endDateTime: event.end?.dateTime ?? null,
            endDate: event.end?.date ?? null,
            isAllDay,
          })
        })
      }

      // Order: all-day events first (pinned globally), then timed events chronological (D-09)
      const allDayEvents = allItems.filter((e) => e.isAllDay)
      const timedEvents = allItems.filter((e) => !e.isAllDay)

      // Timed events from Google Calendar are already in startTime order (orderBy:'startTime')
      // For multiple calendars, sort timed events by startDateTime
      timedEvents.sort((a, b) => {
        const aTime = a.startDateTime ?? ''
        const bTime = b.startDateTime ?? ''
        return aTime.localeCompare(bTime)
      })

      // Apply upcoming cap: keep ALL events whose local calendar day is today;
      // cap events after today to the soonest UPCOMING_CAP by start time.
      // Cap value: 10 upcoming — never empty when anything is scheduled in the
      // horizon, never unbounded. Covers a typical week's glance at once.
      const UPCOMING_CAP = 10

      // Helper: derive the local date key (YYYY-MM-DD) for a timed event's start,
      // using the same tz logic as todayKey above.
      const localDayKey = (startDateTime: string): string => {
        const d = new Date(startDateTime)
        if (!config.calendarTimeZone) {
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        }
        const parts = new Intl.DateTimeFormat('en-CA', {
          timeZone: config.calendarTimeZone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).formatToParts(d)
        const g = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
        return `${g('year')}-${g('month')}-${g('day')}`
      }

      // Partition timed events into today vs upcoming
      const todayTimedEvents = timedEvents.filter((e) =>
        e.startDateTime ? localDayKey(e.startDateTime) === todayKey : false,
      )
      const upcomingTimedEvents = timedEvents
        .filter((e) => (e.startDateTime ? localDayKey(e.startDateTime) > todayKey : false))
        .slice(0, UPCOMING_CAP)

      // All-day events: partition similarly for capping (keep all-day today + cap upcoming all-day)
      // All-day events use startDate (YYYY-MM-DD) directly for day comparison
      const todayAllDayEvents = allDayEvents.filter((e) => e.startDate === todayKey)
      const upcomingAllDayEvents = allDayEvents.filter(
        (e) => e.startDate != null && e.startDate > todayKey,
      )
      // Count all-day upcoming against the cap shared with timed upcoming
      const remainingCap = Math.max(0, UPCOMING_CAP - upcomingTimedEvents.length)
      const cappedUpcomingAllDay = upcomingAllDayEvents.slice(0, remainingCap)

      // Merge everything and sort strictly chronologically so the nearest upcoming
      // event is first (D-09 revised per UAT). An all-day event sorts at the start
      // of its own day (so it still leads that day's timed events), but a later
      // day's all-day event no longer jumps ahead of an earlier day's timed events.
      const startMs = (e: CalendarEvent): number => {
        if (e.isAllDay && e.startDate) return new Date(`${e.startDate}T00:00:00`).getTime()
        if (e.startDateTime) return new Date(e.startDateTime).getTime()
        return 0
      }
      const merged = [
        ...todayAllDayEvents,
        ...cappedUpcomingAllDay,
        ...todayTimedEvents,
        ...upcomingTimedEvents,
      ].sort((a, b) => startMs(a) - startMs(b))

      this.lastFetchedAt = new Date()
      this.cachedData = {
        events: merged,
        authenticated: true,
      }

      return this.cachedData
    } catch (err) {
      // Auth error classification (Pattern 7, Pitfall 10)
      // T-04-23: log error type only, never event content
      const msg = err instanceof Error ? err.message : 'Unknown error'
      const isAuthErr =
        msg.includes('invalid_grant') ||
        msg.includes('Token has been expired') ||
        (err as { status?: number }).status === 401
      if (isAuthErr) {
        // CR-02: A revoked/expired token is authoritative. Drop the stale
        // authenticated:true snapshot so subsequent (and concurrent) getOrFetch
        // callers don't keep serving pre-revocation data for the rest of the TTL —
        // the next poll re-evaluates and the panel reaches the Reconnect state.
        this.cachedData = null
        this.lastFetchedAt = null
      }
      throw new Error(isAuthErr ? 'AUTH_ERROR' : msg)
    }
  }

  /**
   * Return cached data if still fresh, otherwise fetch.
   * @param maxAgeMs Cache TTL in milliseconds (600_000 = 10 min for calendar)
   */
  async getOrFetch(maxAgeMs: number): Promise<CalendarData> {
    const now = Date.now()
    if (
      this.cachedData &&
      this.lastFetchedAt &&
      now - this.lastFetchedAt.getTime() < maxAgeMs
    ) {
      return this.cachedData
    }
    return this.fetch()
  }
}

export const calendarProvider = new CalendarProvider()
