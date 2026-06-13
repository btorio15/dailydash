/**
 * Per-panel shimmer skeletons matching UI-SPEC "Skeleton shapes per panel".
 * Each skeleton uses the .shimmer CSS class on var(--muted) fills.
 * No hard-coded hex or magic numbers — all sizes from UI-SPEC spec values.
 *
 * UI-SPEC skeleton shapes:
 *   Uptime:     4 rows h-[28px] — dot (circle) + bar
 *   Email:      4 two-line rows (sender + subject)
 *   Weather:    48px temp block + condition line below
 *   Agents:     3 rows matching agent list row structure
 *   Notes:      2 rows (project name + single TODO line)
 *   Calendar:   3 rows (time chip + title bar)
 *   Quick Links: 3x3 grid of 40x40px square skeletons
 */

/** Row height per UI-SPEC compact density: 28px */
const ROW_H = '28px'
/** Gap between rows uses --space-2 */
const ROW_GAP = 'var(--space-2)'

function ShimmerBar({
  width = '100%',
  height = ROW_H,
  borderRadius = 'var(--radius-sm)',
  style,
}: {
  width?: string
  height?: string
  borderRadius?: string
  style?: React.CSSProperties
}) {
  return (
    <div
      className="shimmer"
      style={{
        width,
        height,
        borderRadius,
        background: 'var(--muted)',
        flexShrink: 0,
        ...style,
      }}
    />
  )
}

function ShimmerCircle({ size = '12px' }: { size?: string }) {
  return (
    <div
      className="shimmer"
      style={{
        width: size,
        height: size,
        borderRadius: 'var(--radius-full)',
        background: 'var(--muted)',
        flexShrink: 0,
      }}
    />
  )
}

/** Uptime: 4 rows of h-28px with left status-dot circle + text-width bar */
export function UptimeSkeleton() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: ROW_GAP,
        height: '100%',
      }}
    >
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            height: ROW_H,
          }}
        >
          <ShimmerCircle size="10px" />
          <ShimmerBar width={`${60 + (i % 3) * 10}%`} height="12px" />
        </div>
      ))}
    </div>
  )
}

/** Email: 4 two-line rows (sender line + subject line) */
export function EmailSkeleton() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: ROW_GAP,
        height: '100%',
      }}
    >
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
          }}
        >
          {/* Sender line — slightly shorter */}
          <ShimmerBar width={`${45 + (i % 2) * 15}%`} height="10px" />
          {/* Subject line — full width */}
          <ShimmerBar width={`${75 + (i % 3) * 8}%`} height="10px" />
        </div>
      ))}
    </div>
  )
}

/** Weather: 48px centered temp block + condition line below */
export function WeatherSkeleton() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 'var(--space-2)',
        paddingTop: 'var(--space-2)',
      }}
    >
      {/* Temperature display block: 48px height per UI-SPEC */}
      <ShimmerBar width="80px" height="48px" borderRadius="var(--radius)" />
      {/* Condition line */}
      <ShimmerBar width="60%" height="10px" />
    </div>
  )
}

/** Agents: 3 rows matching agent list row structure */
export function AgentsSkeleton() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: ROW_GAP,
        height: '100%',
      }}
    >
      {Array.from({ length: 3 }).map((_, i) => (
        <div
          key={i}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            height: ROW_H,
          }}
        >
          <ShimmerCircle size="8px" />
          <ShimmerBar width={`${50 + (i % 3) * 12}%`} height="12px" />
          <ShimmerBar width="40px" height="12px" style={{ marginLeft: 'auto' }} />
        </div>
      ))}
    </div>
  )
}

/** Notes: 2 rows (project name + TODO line) */
export function NotesSkeleton() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: ROW_GAP,
        height: '100%',
      }}
    >
      {Array.from({ length: 2 }).map((_, i) => (
        <div
          key={i}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
          }}
        >
          {/* Project name */}
          <ShimmerBar width={`${50 + i * 10}%`} height="10px" />
          {/* TODO line */}
          <ShimmerBar width={`${70 + i * 8}%`} height="10px" />
        </div>
      ))}
    </div>
  )
}

/** Calendar: 3 rows with time chip + event title bar */
export function CalendarSkeleton() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: ROW_GAP,
        height: '100%',
      }}
    >
      {Array.from({ length: 3 }).map((_, i) => (
        <div
          key={i}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            height: ROW_H,
          }}
        >
          {/* Time chip */}
          <ShimmerBar width="44px" height="18px" borderRadius="var(--radius-sm)" />
          {/* Event title */}
          <ShimmerBar width={`${50 + (i % 3) * 12}%`} height="12px" />
        </div>
      ))}
    </div>
  )
}

/** Quick Links: 3x3 grid of 40x40px square skeletons */
export function QuickLinksSkeleton() {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 40px)',
        gap: 'var(--space-2)',
        justifyContent: 'start',
      }}
    >
      {Array.from({ length: 9 }).map((_, i) => (
        <ShimmerBar
          key={i}
          width="40px"
          height="40px"
          borderRadius="var(--radius)"
        />
      ))}
    </div>
  )
}

/** Map from panel id to its skeleton component */
export const PANEL_SKELETONS: Record<
  string,
  React.ComponentType
> = {
  uptime: UptimeSkeleton,
  email: EmailSkeleton,
  weather: WeatherSkeleton,
  agents: AgentsSkeleton,
  notes: NotesSkeleton,
  calendar: CalendarSkeleton,
  quicklinks: QuickLinksSkeleton,
}
