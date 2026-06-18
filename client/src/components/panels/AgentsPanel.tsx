/**
 * AgentsPanel — live Claude Code agent jobs panel.
 *
 * Consumes useAgents() and renders the JOBS list per the UI-SPEC 03-UI-SPEC.md.
 * Handles all five panel states:
 *   1. Loading (initial fetch, no data yet) — AgentsSkeleton
 *   2. Refresh (data present, background refetch) — content fades to 60% opacity
 *   3. Error — centered error block with Retry Connection
 *   4. Empty — "No active jobs" centered block
 *   5. Populated — scrollable JOBS list with per-job rows
 *
 * PanelShell is NEVER conditionally unmounted (D-09, Pitfall 5).
 * All colors via CSS variables — no hex, no Tailwind color utilities.
 * T-03-09: job name/intent rendered as React text children (auto-escaped) —
 *   never via dangerouslySetInnerHTML.
 */
import { useState } from 'react'
import { Bot, AlertCircle, AlertTriangle } from 'lucide-react'
import { useAgents } from '@/lib/api'
import type { AgentJob } from '@/lib/api'
import { formatDurationCompact } from '@/lib/format'
import { PanelShell } from './PanelShell'
import { AgentsSkeleton } from './PanelSkeletons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FitToBox } from '@/components/layout/FitToBox'

// ─── Agent state → caption-dot token mapping (UI-SPEC § Caption Dot Logic) ────

type StatusToken = 'up' | 'down' | 'paused' | 'unknown'

function computeAgentStatus(jobs: AgentJob[]): StatusToken {
  if (jobs.length === 0) return 'unknown'
  if (jobs.some((j) => j.state === 'failed')) return 'down'
  if (jobs.some((j) => j.state === 'blocked')) return 'paused'
  if (jobs.some((j) => j.state === 'running')) return 'up'
  if (jobs.every((j) => j.state === 'done')) return 'up'
  return 'unknown'
}

// ─── Agent state → CSS token mapping (UI-SPEC § Agent State Colors) ──────────

const STATE_TOKEN: Record<AgentJob['state'], string> = {
  running:    'var(--primary)',
  blocked:    'var(--status-paused)',
  done:       'var(--status-up)',
  stopped:    'var(--status-unknown)',
  failed:     'var(--status-down)',
  unreadable: 'var(--status-unknown)',
}

// ─── Agent state → badge text (UI-SPEC § State Badge) ────────────────────────

const BADGE_TEXT: Record<AgentJob['state'], string> = {
  running:    'RUNNING',
  blocked:    'BLOCKED',
  done:       'DONE',
  stopped:    'STOPPED',
  failed:     'FAILED',
  unreadable: 'UNREADABLE',
}

// ─── Job name resolution (UI-SPEC § Job Name — Name source rule) ─────────────

function resolveJobName(job: AgentJob): { display: string; isId: boolean } {
  if (job.name && job.name.trim()) {
    return { display: job.name, isId: false }
  }
  if (job.intent && job.intent.trim()) {
    return { display: job.intent.slice(0, 40), isId: false }
  }
  // Fall back to 8-char truncated ID (monospace)
  return { display: job.id.slice(0, 8), isId: true }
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

// ─── Job row ─────────────────────────────────────────────────────────────────

function JobRow({ job }: { job: AgentJob }) {
  const { state } = job
  // Hover state — inline styles cannot trigger :hover, so toggle the accent
  // background via mouse handlers (UI-SPEC § Hover state: background → --accent).
  const [isHovered, setIsHovered] = useState(false)
  const colorToken = STATE_TOKEN[state]
  const badgeText = BADGE_TEXT[state]
  const isUnreadable = state === 'unreadable'
  const isDimmed = state === 'done' || state === 'stopped'
  const isRunning = state === 'running'

  // Name display logic
  const nameColor = (state === 'done' || state === 'stopped' || isUnreadable)
    ? 'var(--muted-foreground)'
    : 'var(--foreground)'

  // Elapsed time for running jobs.
  // WR-02: guard against NaN (invalid createdAt) and negative durations (createdAt in
  // the future via clock skew) — both would render "NaN min" / "-1 min" to the user.
  let elapsed: string | null = null
  if (isRunning && job.createdAt) {
    const ms = Date.now() - new Date(job.createdAt).getTime()
    if (Number.isFinite(ms) && ms >= 0) {
      elapsed = formatDurationCompact(ms / 1000)
    }
  }

  // Resolve display name for unreadable (always use id)
  let displayName: string
  let isId: boolean
  if (isUnreadable) {
    displayName = job.id.slice(0, 8)
    isId = true
  } else {
    const resolved = resolveJobName(job)
    displayName = resolved.display
    isId = resolved.isId
  }

  // aria-label per UI-SPEC § Accessibility.
  // Unreadable rows use the FULL job ID (not the 8-char truncated displayName) so
  // screen-reader users can identify the specific job; the visible label stays truncated.
  const ariaLabel = isUnreadable
    ? `Job ${job.id}, state: unreadable`
    : `${displayName}, state: ${state}`

  return (
    <li
      aria-label={ariaLabel}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-1)',
        opacity: isDimmed ? 0.7 : 1,
        backgroundColor: isHovered ? 'var(--accent)' : 'transparent',
        transition: 'background 120ms ease-out',
        borderRadius: 'var(--radius-sm)',
        paddingLeft: 'var(--space-1)',
        paddingRight: 'var(--space-1)',
      }}
    >
      {/* Name row — 28px height */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-2)',
          height: '28px',
        }}
      >
        {/* State dot or AlertTriangle for unreadable */}
        {isUnreadable ? (
          <AlertTriangle
            aria-hidden="true"
            style={{
              width: '12px',
              height: '12px',
              color: 'var(--status-unknown)',
              flexShrink: 0,
            }}
          />
        ) : (
          <span
            aria-hidden="true"
            style={{
              display: 'inline-block',
              width: '8px',
              height: '8px',
              borderRadius: 'var(--radius-full)',
              background: colorToken,
              flexShrink: 0,
            }}
          />
        )}

        {/* Job name — truncates */}
        <span
          style={{
            flex: '1 1 0',
            fontSize: isId ? 'var(--text-label)' : 'var(--text-body)',
            fontWeight: 400,
            color: nameColor,
            overflow: 'hidden',
            whiteSpace: 'nowrap',
            textOverflow: 'ellipsis',
            lineHeight: 1.3,
            fontFamily: isId ? 'ui-monospace, monospace' : undefined,
          }}
        >
          {displayName}
        </span>

        {/* State badge */}
        <Badge
          aria-hidden="true"
          style={{
            fontSize: 'var(--text-label)',
            fontWeight: 400,
            padding: 'var(--space-1) var(--space-2)',
            borderRadius: 'var(--radius-sm)',
            background: `color-mix(in oklch, ${colorToken} 20%, transparent)`,
            color: colorToken,
            border: `1px solid color-mix(in oklch, ${colorToken} 30%, transparent)`,
            flexShrink: 0,
            lineHeight: 1,
          }}
        >
          {badgeText}
        </Badge>

        {/* Elapsed time — running jobs only */}
        {isRunning && elapsed && (
          <span
            aria-label={`${elapsed} elapsed`}
            style={{
              fontSize: 'var(--text-label)',
              fontWeight: 400,
              color: 'var(--primary)',
              flexShrink: 0,
              lineHeight: 1,
            }}
          >
            {elapsed}
          </span>
        )}
      </div>

      {/* Intent snippet — shown when intent is non-empty AND not unreadable */}
      {!isUnreadable && job.intent && job.intent.trim() ? (
        <span
          style={{
            fontSize: 'var(--text-label)',
            fontWeight: 400,
            color: 'var(--muted-foreground)',
            lineHeight: 1.4,
            overflow: 'hidden',
            whiteSpace: 'nowrap',
            textOverflow: 'ellipsis',
            paddingLeft: 'var(--space-4)',   // offset past dot (8px) + gap (--space-2 = 8px) = --space-4 (16px)
          }}
        >
          {job.intent}
        </span>
      ) : null}
    </li>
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
        Could not load AGENTS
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
      <Bot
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
        No active jobs
      </p>
      <p
        style={{
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
          margin: 0,
          maxWidth: '200px',
        }}
      >
        Jobs from ~/.claude/jobs/ will appear here.
      </p>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export function AgentsPanel() {
  const { data: resp, isLoading, isFetching, isError, refetch } = useAgents()

  const jobs = resp?.data?.jobs ?? []
  const overallStatus = computeAgentStatus(jobs)
  const lastFetchedAt = resp?.lastFetchedAt ?? null

  // WR-02 pattern: base hasData on real populated flag
  const hasData = !isLoading && resp?.data != null && jobs.length > 0
  const contentOpacity = isFetching && hasData ? 0.6 : 1

  return (
    <PanelShell
      name="AGENTS"
      Icon={Bot}
      refreshLabel="Refresh AGENTS"
      isLoading={isLoading}
      isFetching={isFetching}
      onRefresh={() => refetch()}
      lastFetchedAt={lastFetchedAt}
      statusDot={overallStatus}
    >
      {/* State 1: Initial load — show skeleton */}
      {isLoading ? (
        <AgentsSkeleton />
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
          ) : /* State 4: Empty — no jobs */
          jobs.length === 0 ? (
            <EmptyBlock />
          ) : (
            /* State 5: Populated — JOBS list scaled to always fit the panel
               (FitToBox shrinks it if there are many jobs; never scrolls/clips). */
            <FitToBox>
              <div style={{ flex: '0 0 auto' }}>
                <SectionLabel text="JOBS" />
                <ul
                  role="list"
                  aria-label="Agent job list"
                  style={{
                    listStyle: 'none',
                    padding: 0,
                    margin: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 'var(--space-2)',
                  }}
                >
                  {jobs.map((job) => (
                    <JobRow key={job.id} job={job} />
                  ))}
                </ul>
              </div>
            </FitToBox>
          )}
        </div>
      )}
    </PanelShell>
  )
}
