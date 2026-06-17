/**
 * CalendarPanel — Google Calendar today's events panel.
 *
 * Consumes useCalendar() and renders today's events per 04-UI-SPEC.md.
 * Handles all 7 panel states:
 *   1. Loading (initial fetch, no data yet) — CalendarSkeleton
 *   2. Refresh (data present, background refetch) — content at 60% opacity
 *   3. Connect (not authenticated, D-01) — ConnectBlock with /api/auth/google CTA
 *   4. Reconnect (AUTH_ERROR, D-02) — ReconnectBlock with /api/auth/google CTA
 *   5. Error (non-auth API failure) — ErrorBlock with Retry Connection
 *   6. Empty (authenticated, no events today) — EmptyBlock "No events today"
 *   7. Populated — all-day section (if any) + separator + timed ScrollArea
 *
 * Event ordering (D-09):
 *   - All-day events pinned at top; timed events chronological
 *   - All-day section has "ALL DAY" label above (omitted if no all-day events)
 *   - Separator between all-day and timed sections
 *
 * In-progress detection: client-side comparison of current time to event
 * start/end; triggers row tint + left border + semibold + IN PROGRESS badge.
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

/** State 6: Authenticated + no events today */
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
        No events today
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

// ─── All-day event row ───────────────────────────────────────────────────────

function AllDayEventRow({ event }: { event: CalendarEvent }) {
  return (
    <li
      aria-label={`${event.title}, all day`}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-2)',
        height: '28px',
        padding: '0',
        borderRadius: 'var(--radius-sm)',
        cursor: 'default',
        overflow: 'hidden',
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

function TimedEventRow({ event }: { event: CalendarEvent }) {
  const inProgress = isEventInProgress(event)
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
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-2)',
        height: '28px',
        padding: '0 var(--space-1)',
        borderRadius: 'var(--radius-sm)',
        cursor: 'default',
        // In-progress: subtle blue tint + left border
        ...(inProgress
          ? {
              background: 'color-mix(in oklch, var(--primary) 10%, transparent)',
              borderLeft: '2px solid var(--primary)',
              paddingLeft: 'calc(var(--space-1) - 2px)', // compensate for border-left
            }
          : {}),
        overflow: 'hidden',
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

// ─── Main component ──────────────────────────────────────────────────────────

export function CalendarPanel() {
  const { data: resp, isLoading, isFetching, isError, refetch } = useCalendar()

  const events = resp?.data?.events ?? []
  const authenticated = resp?.data?.authenticated
  const lastFetchedAt = resp?.lastFetchedAt ?? null
  const responseError = resp?.error ?? null

  // Separate all-day from timed events (server already orders: all-day first, then timed)
  const allDayEvents = events.filter((e) => e.isAllDay)
  const timedEvents = events.filter((e) => !e.isAllDay)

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
          ) : /* State 6: Empty — authenticated, no events today */
          events.length === 0 ? (
            <EmptyBlock />
          ) : (
            /* State 7: Populated — all-day section + separator + timed ScrollArea */
            <>
              {/* All-day section — flex: 0 0 auto (pinned, not scrollable) */}
              {allDayEvents.length > 0 && (
                <div style={{ flexShrink: 0 }}>
                  {/* "ALL DAY" section label */}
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
                    {allDayEvents.map((event) => (
                      <AllDayEventRow key={event.id} event={event} />
                    ))}
                  </ul>
                </div>
              )}

              {/* Separator between all-day and timed sections (only when both exist) */}
              {allDayEvents.length > 0 && timedEvents.length > 0 && (
                <Separator
                  style={{
                    background: 'var(--border)',
                    flexShrink: 0,
                    margin: 'var(--space-1) 0',
                  }}
                />
              )}

              {/* Timed events — ScrollArea, flex: 1 1 0 */}
              {timedEvents.length > 0 && (
                <ScrollArea
                  aria-label="Today's calendar events"
                  style={{ flex: 1, minHeight: 0 }}
                >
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
                    {timedEvents.map((event) => (
                      <TimedEventRow key={event.id} event={event} />
                    ))}
                  </ul>
                </ScrollArea>
              )}
            </>
          )}
        </div>
      )}
    </PanelShell>
  )
}
