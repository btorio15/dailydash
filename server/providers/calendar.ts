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
 * WR-06: Compute the "today" midnight-to-midnight window [timeMin, timeMax) as
 * RFC3339 strings anchored in the given IANA timezone, plus the timezone name to
 * pass to events.list. Google Calendar interprets all-day-event boundaries in the
 * calendar's own timezone, so for a user whose calendar timezone differs from the
 * server's process-local timezone an all-day event can otherwise land on the wrong
 * day. When `timeZone` is undefined we reproduce the prior server-local behavior.
 */
export function computeTodayWindow(
  now: Date,
  timeZone: string | undefined,
): { timeMin: string; timeMax: string; timeZone: string | undefined } {
  if (!timeZone) {
    // Prior behavior: server-local midnight-to-midnight.
    const timeMin = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
    const timeMax = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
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
  // timeMax = start of the next calendar-local day, in the same offset. Using
  // 24:00:00 is not valid RFC3339, so derive the next day's date instead.
  const nextDay = new Date(`${ymd}T00:00:00${offset}`)
  nextDay.setUTCDate(nextDay.getUTCDate() + 1)
  const nextParts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(nextDay)
  const nextGet = (type: string) => nextParts.find((p) => p.type === type)?.value ?? ''
  const nextYmd = `${nextGet('year')}-${nextGet('month')}-${nextGet('day')}`
  const nextOffset = timezoneOffsetString(nextDay, timeZone)
  const timeMax = `${nextYmd}T00:00:00${nextOffset}`

  return { timeMin, timeMax, timeZone }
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
   * Fetch today's calendar events.
   *
   * Short-circuits to { events: [], authenticated: false } when
   * isAuthenticated() is false — no Calendar API call is made.
   *
   * When authenticated:
   *  1. Compute timeMin/timeMax as local midnight-to-midnight (D-09)
   *  2. events.list with singleEvents:true + orderBy:'startTime' (Pitfall 5)
   *  3. Filter declined events (attendees[self].responseStatus === 'declined')
   *  4. Separate all-day from timed; all-day pinned first (D-09)
   *  5. Map to CalendarEvent and return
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

      // Compute the today window (D-09). WR-06: anchor it in the configured calendar
      // timezone when set so all-day events land on the correct day regardless of the
      // server's process-local timezone; fall back to server-local otherwise.
      const now = new Date()
      const { timeMin, timeMax, timeZone } = computeTodayWindow(now, config.calendarTimeZone)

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

      // Order: all-day events first (pinned), then timed events chronological (D-09)
      const allDayEvents = allItems.filter((e) => e.isAllDay)
      const timedEvents = allItems.filter((e) => !e.isAllDay)

      // Timed events from Google Calendar are already in startTime order (orderBy:'startTime')
      // For multiple calendars, sort timed events by startDateTime
      timedEvents.sort((a, b) => {
        const aTime = a.startDateTime ?? ''
        const bTime = b.startDateTime ?? ''
        return aTime.localeCompare(bTime)
      })

      this.lastFetchedAt = new Date()
      this.cachedData = {
        events: [...allDayEvents, ...timedEvents],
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
