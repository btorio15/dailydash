/**
 * CalendarPanel — Google Calendar events panel.
 *
 * Consumes useCalendar() and renders today's events PLUS the soonest upcoming
 * events, grouped by local calendar day with headers. Handles all 7 panel states:
 *   1. Loading (initial fetch, no data yet) — CalendarSkeleton
 *   2. Refresh (data present, background refetch) — content at 60% opacity
 *   3. Connect (not authenticated, D-01) — ConnectBlock with /api/auth/google CTA
 *   4. Reconnect (AUTH_ERROR, D-02) — ReconnectBlock with /api/auth/google CTA
 *   5. Error (non-auth API failure) — ErrorBlock with Retry Connection
 *   6. Empty (authenticated, no events at all — neither today nor upcoming) — EmptyBlock
 *   7. Populated — grouped by local calendar day with Today/Tomorrow/"Wed Jun 18" headers
 *
 * Event grouping (client-side):
 *   - The provider returns a flat ordered list spanning today + upcoming horizon.
 *   - CalendarPanel groups by local calendar day for rendering.
 *   - Day header labels: "Today" / "Tomorrow" / "Wed Jun 18" (toLocaleDateString en-US)
 *   - Within each day: all-day events first (AllDayEventRow), then timed chronological
 *     (TimedEventRow). Preserves arrival order from server (server already orders
 *     all-day first globally, so per-day re-partition is needed).
 *
 * In-progress detection: client-side comparison of current time to event
 * start/end; triggers row tint + left border + semibold + IN PROGRESS badge.
 * In-progress highlight applies ONLY to today's timed events (allowInProgress=false
 * passed to TimedEventRow for non-today groups).
 *
 * Time format: 12-hour via toLocaleTimeString('en-US', { hour12: true }) (D-10).
 *
 * PanelShell is NEVER conditionally unmounted — state is handled via children.
 * T-04-21: event titles rendered as React text children only —
 *   no dangerouslySetInnerHTML anywhere (XSS prevention from untrusted calendar content).
 * T-04-22: no tokens reach the browser; panel consumes PanelResponse JSON only.
 * T-04-24: ReconnectBlock shown ONLY on AUTH_ERROR; generic errors show ErrorBlock.
 *
 * All colors via CSS-variable design tokens — no hex, no Tailwind color utilities.
 */
import { useState } from 'react'
import { Calendar, CalendarOff, AlertCircle } from 'lucide-react'
import { useCalendar } from '@/lib/api'
import type { CalendarEvent } from '@/lib/api'
import { PanelShell } from './PanelShell'
import { CalendarSkeleton } from './PanelSkeletons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'

// ─── Panel state blocks (non-populated) ─────────────────────────────────────

/** D-01: Not authenticated — show OAuth connect CTA with Calendar icon */
function ConnectBlock() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--space-2)',
        textAlign: 'center',
        height: '100%',
      }}
    >
      <Calendar
        style={{
          width: '16px',
          height: '16px',
          color: 'var(--muted-foreground)',
          flexShrink: 0,
        }}
        aria-hidden="true"
      />
      <p
        style={{
          fontSize: 'var(--text-body)',
          fontWeight: 400,
          color: 'var(--foreground)',
          margin: 0,
        }}
      >
        Connect Google to see your calendar
      </p>
      <Button
        variant="default"
        size="sm"
        onClick={() => {
          window.location.href = '/api/auth/google'
        }}
        aria-label="Connect Google account"
      >
        Connect Google Account
      </Button>
    </div>
  )
}

/** D-02: Token failure — show Reconnect CTA; triggered by AUTH_ERROR in response.error */
function ReconnectBlock() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--space-2)',
        textAlign: 'center',
        height: '100%',
      }}
    >
      <AlertCircle
        style={{
          width: '16px',
          height: '16px',
          color: 'var(--status-down)',
          flexShrink: 0,
        }}
        aria-hidden="true"
      />
      <p
        style={{
          fontSize: 'var(--text-body)',
          fontWeight: 400,
          color: 'var(--foreground)',
          margin: 0,
        }}
      >
        Google account disconnected
      </p>
      <p
        style={{
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
          margin: 0,
          maxWidth: '220px',
        }}
      >
        Your session expired or access was revoked. Reconnect to continue.
      </p>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          window.location.href = '/api/auth/google'
        }}
        aria-label="Reconnect Google account"
      >
        Reconnect Google
      </Button>
    </div>
  )
}

/** State 5: Non-auth error */
function ErrorBlock({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--space-2)',
        textAlign: 'center',
        height: '100%',
      }}
    >
      <AlertCircle
        style={{ width: '16px', height: '16px', color: 'var(--status-down)', flexShrink: 0 }}
        aria-hidden="true"
      />
      <p
        style={{
          fontSize: 'var(--text-body)',
          fontWeight: 400,
          color: 'var(--foreground)',
          margin: 0,
        }}
      >
        Could not load CALENDAR
      </p>
      <p
        style={{
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
          margin: 0,
        }}
      >
        Check the backend is running, then retry.
      </p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Retry Connection
      </Button>
    </div>
  )
}

/** State 6: Authenticated + no events at all (today empty AND nothing upcoming) */
function EmptyBlock() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--space-2)',
        textAlign: 'center',
        height: '100%',
      }}
    >
      <CalendarOff
        style={{ width: '16px', height: '16px', color: 'var(--muted-foreground)', flexShrink: 0 }}
        aria-hidden="true"
      />
      <p
        style={{
          fontSize: 'var(--text-body)',
          fontWeight: 400,
          color: 'var(--foreground)',
          margin: 0,
        }}
      >
        No upcoming events
      </p>
      <p
        style={{
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
          margin: 0,
        }}
      >
        Your calendar is clear.
      </p>
    </div>
  )
}

// ─── Time formatting ─────────────────────────────────────────────────────────

/**
 * Format a timed event's startDateTime ISO string into a 12-hour time chip (D-10).
 * e.g. "9:00 AM", "10:30 AM", "2:00 PM"
 */
function formatEventTime(startDateTime: string): string {
  try {
    const date = new Date(startDateTime)
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
  } catch {
    return ''
  }
}

// ─── In-progress detection ──────────────────────────────────────────────────

/**
 * Returns true if the current local time is between the event's start and end.
 * Client-side comparison — no server flag needed.
 */
function isEventInProgress(event: CalendarEvent): boolean {
  if (event.isAllDay || !event.startDateTime || !event.endDateTime) return false
  const now = Date.now()
  const start = new Date(event.startDateTime).getTime()
  const end = new Date(event.endDateTime).getTime()
  return now >= start && now < end
}

/**
 * Returns true if the event's end time has passed current local time.
 * Used to render past events at reduced emphasis.
 */
function isEventPast(event: CalendarEvent): boolean {
  if (event.isAllDay || !event.endDateTime) return false
  return Date.now() >= new Date(event.endDateTime).getTime()
}

// ─── Day grouping helpers ─────────────────────────────────────────────────────

/** Get the local YYYY-MM-DD key for a calendar event's start. */
function eventDayKey(event: CalendarEvent): string {
  if (event.isAllDay && event.startDate) {
    return event.startDate
  }
  if (event.startDateTime) {
    const d = new Date(event.startDateTime)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  return ''
}

interface DayGroup {
  dayKey: string
  label: string
  allDay: CalendarEvent[]
  timed: CalendarEvent[]
}

/**
 * Group an ordered flat event array into day groups for rendering.
 * Returns an array of day groups in earliest-first order.
 * Within each group: all-day events first, then timed chronologically.
 */
function groupEventsByDay(events: CalendarEvent[]): DayGroup[] {
  const today = new Date()
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const tomorrow = new Date(today)
  tomorrow.setDate(today.getDate() + 1)
  const tomorrowKey = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`

  const groupMap = new Map<string, DayGroup>()
  const groupOrder: string[] = []

  for (const event of events) {
    const key = eventDayKey(event)
    if (!key) continue

    if (!groupMap.has(key)) {
      // Derive the header label for this day
      let label: string
      if (key === todayKey) {
        label = 'Today'
      } else if (key === tomorrowKey) {
        label = 'Tomorrow'
      } else {
        // "Wed Jun 18" style
        const d = new Date(`${key}T12:00:00`) // noon avoids DST edge cases
        label = d.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        })
      }
      groupMap.set(key, { dayKey: key, label, allDay: [], timed: [] })
      groupOrder.push(key)
    }

    const group = groupMap.get(key)!
    if (event.isAllDay) {
      group.allDay.push(event)
    } else {
      group.timed.push(event)
    }
  }

  // Sort timed events within each group by startDateTime (preserves server order mostly)
  for (const group of groupMap.values()) {
    group.timed.sort((a, b) => (a.startDateTime ?? '').localeCompare(b.startDateTime ?? ''))
  }

  return groupOrder.map((key) => groupMap.get(key)!)
}

// ─── All-day event row ───────────────────────────────────────────────────────

function AllDayEventRow({ event }: { event: CalendarEvent }) {
  const [isHovered, setIsHovered] = useState(false)

  return (
    <li
      aria-label={`${event.title}, all day`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-2)',
        height: '28px',
        padding: '0',
        borderRadius: 'var(--radius-sm)',
        cursor: 'default',
        overflow: 'hidden',
        backgroundColor: isHovered ? 'var(--accent)' : 'transparent',
        transition: 'background 120ms ease-out',
      }}
    >
      {/* Circle indicator — 6px circle, --primary */}
      <span
        aria-hidden="true"
        style={{
          display: 'inline-block',
          width: '6px',
          height: '6px',
          borderRadius: 'var(--radius-full)',
          background: 'var(--primary)',
          flexShrink: 0,
        }}
      />
      <span
        style={{
          fontSize: 'var(--text-body)',
          fontWeight: 400,
          color: 'var(--foreground)',
          flex: '1 1 0',
          overflow: 'hidden',
          whiteSpace: 'nowrap',
          textOverflow: 'ellipsis',
          lineHeight: 1.3,
        }}
      >
        {event.title}
      </span>
    </li>
  )
}

// ─── Timed event row ─────────────────────────────────────────────────────────

function TimedEventRow({
  event,
  allowInProgress = true,
}: {
  event: CalendarEvent
  allowInProgress?: boolean
}) {
  const [isHovered, setIsHovered] = useState(false)
  const inProgress = allowInProgress && isEventInProgress(event)
  const isPast = isEventPast(event)
  const timeLabel = event.startDateTime ? formatEventTime(event.startDateTime) : ''

  const ariaLabel = [
    timeLabel,
    event.title,
    inProgress ? ', in progress' : '',
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <li
      aria-label={ariaLabel}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-2)',
        height: '28px',
        padding: '0 var(--space-1)',
        borderRadius: 'var(--radius-sm)',
        cursor: 'default',
        // In-progress: subtle blue tint + left border (always-on, not clobbered by hover)
        // Non-in-progress: hover tints to --accent
        backgroundColor: inProgress
          ? 'color-mix(in oklch, var(--primary) 10%, transparent)'
          : isHovered
            ? 'var(--accent)'
            : 'transparent',
        ...(inProgress
          ? {
              borderLeft: '2px solid var(--primary)',
              paddingLeft: 'calc(var(--space-1) - 2px)', // compensate for border-left
            }
          : {}),
        overflow: 'hidden',
        transition: 'background 120ms ease-out',
      }}
    >
      {/* Fixed-width 52px time chip (D-10) — accounts for widest "12:00 PM" */}
      <span
        style={{
          display: 'inline-block',
          width: '52px',
          flexShrink: 0,
          fontSize: 'var(--text-label)',
          fontWeight: 400,
          color: inProgress ? 'var(--foreground)' : 'var(--muted-foreground)',
          lineHeight: 1.3,
          whiteSpace: 'nowrap',
        }}
      >
        {timeLabel}
      </span>

      {/* Event title */}
      <span
        style={{
          flex: '1 1 0',
          fontSize: 'var(--text-body)',
          fontWeight: inProgress ? 600 : 400,
          color:
            inProgress
              ? 'var(--foreground)'
              : isPast
                ? 'var(--muted-foreground)'
                : 'var(--foreground)',
          overflow: 'hidden',
          whiteSpace: 'nowrap',
          textOverflow: 'ellipsis',
          lineHeight: 1.3,
        }}
      >
        {event.title}
      </span>

      {/* IN PROGRESS badge — aria-hidden (aria-label on <li> communicates this) */}
      {inProgress && (
        <Badge
          aria-hidden="true"
          style={{
            fontSize: 'var(--text-label)',
            fontWeight: 400,
            padding: 'var(--space-1) var(--space-2)',
            borderRadius: 'var(--radius-sm)',
            background: 'color-mix(in oklch, var(--primary) 20%, transparent)',
            color: 'var(--primary)',
            border: '1px solid color-mix(in oklch, var(--primary) 30%, transparent)',
            flexShrink: 0,
            lineHeight: 1,
            whiteSpace: 'nowrap',
          }}
        >
          IN PROGRESS
        </Badge>
      )}
    </li>
  )
}

// ─── Day group header ─────────────────────────────────────────────────────────

/**
 * Day section header — "Today" / "Tomorrow" / "Wed Jun 18".
 * Styled like the ALL DAY label: --text-label, --muted-foreground, letter-spacing 0.06em.
 * NOT uppercased — label text reads naturally.
 */
function DayHeader({ label }: { label: string }) {
  return (
    <p
      aria-hidden="false"
      style={{
        fontSize: 'var(--text-label)',
        fontWeight: 400,
        color: 'var(--muted-foreground)',
        letterSpacing: '0.06em',
        margin: '0 0 var(--space-1) 0',
        lineHeight: '20px',
      }}
    >
      {label}
    </p>
  )
}

// ─── Main component ──────────────────────────────────────────────────────────

export function CalendarPanel() {
  const { data: resp, isLoading, isFetching, isError, refetch } = useCalendar()

  const events = resp?.data?.events ?? []
  const authenticated = resp?.data?.authenticated
  const lastFetchedAt = resp?.lastFetchedAt ?? null
  const responseError = resp?.error ?? null

  // Caption dot: --primary when events exist, --status-unknown when none (UI-SPEC)
  // Reconnect uses --status-down; connect/loading/error use --status-unknown
  const statusDot: 'primary' | 'unknown' | 'down' =
    responseError === 'AUTH_ERROR'
      ? 'down'
      : events.length > 0 && authenticated
        ? 'primary'
        : 'unknown'

  const hasData = !isLoading && resp?.data != null && events.length > 0
  const contentOpacity = isFetching && hasData ? 0.6 : 1

  // Group events by local calendar day (client-side)
  const dayGroups = groupEventsByDay(events)

  // Determine which group is "today" for in-progress scoping
  const today = new Date()
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

  return (
    <PanelShell
      name="CALENDAR"
      Icon={Calendar}
      refreshLabel="Refresh CALENDAR"
      isLoading={isLoading}
      isFetching={isFetching}
      onRefresh={() => refetch()}
      lastFetchedAt={lastFetchedAt}
      statusDot={statusDot}
    >
      {/* State 1: Initial load — show skeleton */}
      {isLoading ? (
        <CalendarSkeleton />
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            overflow: 'hidden',
            transition: 'opacity 150ms ease-out',
            opacity: contentOpacity,
          }}
        >
          {/* State 3: Connect — not authenticated (D-01) */}
          {authenticated === false ? (
            <ConnectBlock />
          ) : /* State 4: Reconnect — AUTH_ERROR (D-02, T-04-24) */
          responseError === 'AUTH_ERROR' ? (
            <ReconnectBlock />
          ) : /* State 5: Error (non-auth) */
          isError || (responseError && responseError !== 'AUTH_ERROR') ? (
            <ErrorBlock onRetry={() => refetch()} />
          ) : /* State 6: Empty — authenticated, no events today AND nothing upcoming */
          events.length === 0 ? (
            <EmptyBlock />
          ) : (
            /* State 7: Populated — day-grouped rendering */
            <ScrollArea
              aria-label="Calendar events"
              style={{ flex: 1, minHeight: 0 }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--space-2)',
                }}
              >
                {dayGroups.map((group, groupIndex) => {
                  const isToday = group.dayKey === todayKey
                  const hasAllDay = group.allDay.length > 0
                  const hasTimed = group.timed.length > 0

                  return (
                    <div key={group.dayKey}>
                      {/* Day group header — "Today" / "Tomorrow" / "Wed Jun 18" */}
                      <DayHeader label={group.label} />

                      {/* All-day events for this day */}
                      {hasAllDay && (
                        <div style={{ flexShrink: 0 }}>
                          {/* "ALL DAY" section label (only shown if this day has all-day events) */}
                          <p
                            aria-hidden="false"
                            style={{
                              fontSize: 'var(--text-label)',
                              fontWeight: 400,
                              color: 'var(--muted-foreground)',
                              letterSpacing: '0.06em',
                              textTransform: 'uppercase',
                              margin: '0 0 var(--space-1) 0',
                              lineHeight: '20px',
                            }}
                          >
                            ALL DAY
                          </p>
                          <ul
                            role="list"
                            style={{
                              listStyle: 'none',
                              padding: 0,
                              margin: 0,
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 'var(--space-1)',
                            }}
                          >
                            {group.allDay.map((event) => (
                              <AllDayEventRow key={event.id} event={event} />
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Separator between all-day and timed sections (only when both exist) */}
                      {hasAllDay && hasTimed && (
                        <Separator
                          style={{
                            background: 'var(--border)',
                            flexShrink: 0,
                            margin: 'var(--space-1) 0',
                          }}
                        />
                      )}

                      {/* Timed events for this day */}
                      {hasTimed && (
                        <ul
                          role="list"
                          style={{
                            listStyle: 'none',
                            padding: 0,
                            margin: 0,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 'var(--space-2)',
                          }}
                        >
                          {group.timed.map((event) => (
                            <TimedEventRow
                              key={event.id}
                              event={event}
                              allowInProgress={isToday}
                            />
                          ))}
                        </ul>
                      )}

                      {/* Gap between day groups (not after the last group) */}
                      {groupIndex < dayGroups.length - 1 && (
                        <Separator
                          style={{
                            background: 'var(--border)',
                            flexShrink: 0,
                            margin: 'var(--space-2) 0 0 0',
                          }}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            </ScrollArea>
          )}
        </div>
      )}
    </PanelShell>
  )
}
