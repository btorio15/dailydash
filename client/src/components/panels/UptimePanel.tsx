/**
 * UptimePanel — live uptime status panel.
 *
 * Consumes useUptime() and renders the two-section layout (SINCE LAST OPEN digest
 * + MONITORS list) per the UI-SPEC 02-UI-SPEC.md. Handles all six panel states:
 *   1. Loading (initial fetch, no data yet) — UptimeSkeleton
 *   2. Refresh (data present, background refetch) — content fades to 60% opacity
 *   3. Error — centered error block with Retry Connection
 *   4. Config/no-key — centered config prompt
 *   5. Empty (key valid, zero monitors) — centered empty state
 *   6. Populated — two-section flex layout
 *
 * PanelShell is NEVER conditionally unmounted (D-09, Pitfall 6).
 * All colors via CSS variables — no hex, no Tailwind color utilities.
 */
import { Activity, AlertCircle, Settings2 } from 'lucide-react'
import { useUptime } from '@/lib/api'
import type { UptimeMonitor, UptimeDigestEntry } from '@/lib/api'
import { formatDuration, formatRecoveryTime, formatLastUpdated } from '@/lib/format'
import { PanelShell } from './PanelShell'
import { UptimeSkeleton } from './PanelSkeletons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'

// ─── Overall status (caption dot) ────────────────────────────────────────────

type StatusToken = 'up' | 'down' | 'paused' | 'unknown'

function computeOverallStatus(monitors: UptimeMonitor[]): StatusToken {
  if (monitors.length === 0) return 'unknown'
  if (monitors.some((m) => m.status === 'down')) return 'down'
  if (monitors.some((m) => m.status === 'paused')) return 'paused'
  if (monitors.some((m) => m.status === 'up')) return 'up'
  return 'unknown'
}

// ─── Monitor row ─────────────────────────────────────────────────────────────

function MonitorRow({ monitor }: { monitor: UptimeMonitor }) {
  const { friendly_name, status } = monitor
  const isPaused = status === 'paused'
  const showBadge = status !== 'unknown'

  const badgeText: Record<StatusToken, string> = {
    up: 'UP',
    down: 'DOWN',
    paused: 'PAUSED',
    unknown: '',
  }

  return (
    <li
      aria-label={`${friendly_name}, status: ${status}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-2)',
        height: '28px',
        opacity: isPaused ? 0.55 : 1,
        // Hover background: handled by data attribute for CSS; use inline style transition
        transition: 'background 120ms ease-out',
        borderRadius: 'var(--radius-sm)',
        paddingLeft: '2px',
        paddingRight: '2px',
      }}
    >
      {/* Status dot — 8px circle */}
      <span
        aria-hidden="true"
        style={{
          display: 'inline-block',
          width: '8px',
          height: '8px',
          borderRadius: 'var(--radius-full)',
          background: `var(--status-${status})`,
          flexShrink: 0,
        }}
      />

      {/* Monitor name — truncates */}
      <span
        style={{
          flex: '1 1 0',
          fontSize: 'var(--text-body)',
          fontWeight: 400,
          color: 'var(--foreground)',
          overflow: 'hidden',
          whiteSpace: 'nowrap',
          textOverflow: 'ellipsis',
          lineHeight: 1.3,
        }}
      >
        {friendly_name}
      </span>

      {/* Status badge — hidden for unknown */}
      {showBadge && (
        <Badge
          aria-hidden="true"
          style={{
            fontSize: 'var(--text-label)',
            fontWeight: 400,
            padding: 'var(--space-1) var(--space-2)',
            borderRadius: 'var(--radius-sm)',
            background: `color-mix(in oklch, var(--status-${status}) 20%, transparent)`,
            color: `var(--status-${status})`,
            border: `1px solid color-mix(in oklch, var(--status-${status}) 30%, transparent)`,
            flexShrink: 0,
            lineHeight: 1,
          }}
        >
          {badgeText[status as StatusToken]}
        </Badge>
      )}
    </li>
  )
}

// ─── Digest entry ─────────────────────────────────────────────────────────────

function DigestEntryRow({ entry }: { entry: UptimeDigestEntry }) {
  const isOngoing = entry.type === 'ongoing'

  let text: string
  if (isOngoing) {
    const elapsed = entry.elapsedSeconds != null ? formatDuration(entry.elapsedSeconds) : '?'
    text = `${entry.monitorName} — still down (${elapsed})`
  } else {
    const dur = entry.durationSeconds != null ? formatDuration(entry.durationSeconds) : '?'
    const rec = entry.recoveredAt != null ? formatRecoveryTime(entry.recoveredAt) : '?'
    text = `${entry.monitorName} — down ${dur}, recovered ${rec}`
  }

  return (
    <li
      style={{
        fontSize: 'var(--text-body)',
        fontWeight: 400,
        color: isOngoing ? 'var(--status-down)' : 'var(--foreground)',
        lineHeight: 1.5,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}
    >
      {text}
    </li>
  )
}

// ─── Section label ────────────────────────────────────────────────────────────

function SectionLabel({ text }: { text: string }) {
  return (
    <p
      aria-hidden={false}
      style={{
        fontSize: 'var(--text-label)',
        fontWeight: 400,
        color: 'var(--muted-foreground)',
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        lineHeight: '20px',
        margin: 0,
        marginBottom: 'var(--space-1)',
        flexShrink: 0,
      }}
    >
      {text}
    </p>
  )
}

// ─── Panel states (non-populated) ────────────────────────────────────────────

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
        Could not load UPTIME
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

function ConfigBlock() {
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
      <Settings2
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
        No API key configured
      </p>
      <p
        style={{
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
          margin: 0,
        }}
      >
        Add your UptimeRobot key to
      </p>
      <code
        style={{
          fontFamily: 'ui-monospace, monospace',
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
        }}
      >
        ~/.config/dailydash/secrets.json
      </code>
    </div>
  )
}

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
      <Activity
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
        No monitors found
      </p>
      <p
        style={{
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
          margin: 0,
          maxWidth: '200px',
        }}
      >
        Add monitors in your UptimeRobot account and they&apos;ll appear here automatically.
      </p>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export function UptimePanel() {
  const { data: resp, isLoading, isFetching, isError, refetch } = useUptime()

  // Compute overall status for caption dot
  const monitors = resp?.data?.monitors ?? []
  const overallStatus = computeOverallStatus(monitors)

  // Determine lastFetchedAt for the caption row
  const lastFetchedAt = resp?.lastFetchedAt ?? null

  // WR-02 FIX: base hasData on a real "populated" flag (monitors.length > 0) rather
  // than the overloaded lastFetchedAt. The no-key sentinel (configured:false) and the
  // zero-monitors state both have empty monitors arrays — neither should be faded.
  const hasData = !isLoading && resp?.data != null && resp.data.monitors.length > 0
  const contentOpacity = isFetching && hasData ? 0.6 : 1

  return (
    <PanelShell
      name="UPTIME"
      Icon={Activity}
      refreshLabel="Refresh UPTIME"
      isLoading={isLoading}
      isFetching={isFetching}
      onRefresh={() => refetch()}
      lastFetchedAt={lastFetchedAt}
      statusDot={overallStatus}
    >
      {/* State 1: Initial load — show skeleton */}
      {isLoading ? (
        <UptimeSkeleton />
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            transition: 'opacity 150ms ease-out',
            opacity: contentOpacity,
          }}
        >
          {/* State 3: Error (isError OR envelope error field) */}
          {(isError || resp?.error) ? (
            <ErrorBlock onRetry={() => refetch()} />
          ) : /* State 4: Config/no-key — server returned configured:false discriminator (CR-02).
               * This is now reliably distinct from State 5 (key present, zero monitors). */
          resp?.data?.configured === false ? (
            <ConfigBlock />
          ) : /* State 5: Empty — key valid but zero monitors */
          resp?.data == null || resp.data.monitors.length === 0 ? (
            <EmptyBlock />
          ) : (
            /* State 6: Populated — two-section layout */
            <>
              {/* DIGEST SECTION — flex: 0 0 auto, grows to fit content */}
              <div style={{ flex: '0 0 auto' }}>
                <SectionLabel text="SINCE LAST OPEN" />
                {resp.data.digest.length === 0 ? (
                  <p
                    style={{
                      fontSize: 'var(--text-body)',
                      color: 'var(--muted-foreground)',
                      margin: 0,
                      lineHeight: 1.5,
                    }}
                  >
                    No outages since you last opened dailydash
                  </p>
                ) : (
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
                    {resp.data.digest.map((entry, i) => (
                      <DigestEntryRow key={i} entry={entry} />
                    ))}
                  </ul>
                )}
              </div>

              {/* SEPARATOR — 1px fixed */}
              <Separator
                style={{
                  background: 'var(--border)',
                  flexShrink: 0,
                  margin: 'var(--space-2) 0',
                }}
              />

              {/* MONITORS SECTION — flex: 1, scrollable */}
              <div
                style={{
                  flex: '1 1 0',
                  display: 'flex',
                  flexDirection: 'column',
                  minHeight: 0,
                }}
              >
                <SectionLabel text="MONITORS" />
                <ScrollArea
                  aria-label="Monitor list"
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
                    {resp.data.monitors.map((monitor) => (
                      <MonitorRow key={monitor.id} monitor={monitor} />
                    ))}
                  </ul>
                </ScrollArea>
              </div>
            </>
          )}
        </div>
      )}
    </PanelShell>
  )
}

// Re-export formatLastUpdated for consumers that need it via this module
export { formatLastUpdated }
