/**
 * DashboardGrid — 3-column bento layout, 100dvh.
 *
 * Each column is an independent flex stack so panels can size to their content:
 *   col1 = Uptime (0 0 auto — auto height) → Notes (1 1 0) → Agents (1 1 0, moved from col3)
 *   col2 = Email (fixed half-screen) → QuickLinks (auto) → Calendar (1 1 0)
 *   col3 = Weather (1 1 0 — shortened) → Destination (3 1 0 — tall hero)
 *
 * CSS grid can't size rows independently per column, so the columns are flex
 * stacks. The entrance stagger is preserved via an explicit per-panel delay
 * (PanelMotionWrapper staggerIndex) since panels are no longer direct children
 * of a single stagger container.
 *
 * All panel wrappers are stable — loading state is passed as a prop, never a
 * conditional unmount (D-09: no entrance replay on refetch).
 *
 * Layout: D-04 (locked). Stagger order: Uptime=0, Notes=1, Agents=2, Email=3,
 * Calendar=4, Weather=5, Destination=6, QuickLinks=7.
 */
import { PANEL_REGISTRY } from '@/components/panels/panel-registry'
import type { PanelId } from '@/components/panels/panel-registry'
import { UptimePanel } from '@/components/panels/UptimePanel'
import { AgentsPanel } from '@/components/panels/AgentsPanel'
import { ProjectNotesPanel } from '@/components/panels/ProjectNotesPanel'
import { EmailPanel } from '@/components/panels/EmailPanel'
import { CalendarPanel } from '@/components/panels/CalendarPanel'
import { WeatherPanel } from '@/components/panels/WeatherPanel'
import { QuickLinksPanel } from '@/components/panels/QuickLinksPanel'
import { TodaysDestinationPanel } from '@/components/panels/TodaysDestinationPanel'
import { PanelMotionWrapper } from './DashboardShell'
import styles from './DashboardGrid.module.css'

/** Resolve a panel id to its component element. */
const PANEL_COMPONENTS: Record<PanelId, React.ReactNode> = {
  uptime: <UptimePanel />,
  email: <EmailPanel />,
  weather: <WeatherPanel />,
  agents: <AgentsPanel />,
  notes: <ProjectNotesPanel />,
  calendar: <CalendarPanel />,
  quicklinks: <QuickLinksPanel />,
  destination: <TodaysDestinationPanel />,
}

/** staggerIndex per panel id (UI-SPEC entrance order). */
const STAGGER_INDEX: Record<PanelId, number> = Object.fromEntries(
  PANEL_REGISTRY.map((p) => [p.id, p.staggerIndex]),
) as Record<PanelId, number>

/**
 * Column definition: ordered panel ids + the `flex` value for each panel.
 * `0 0 auto` = size to content (Uptime); `N 1 0` = grow/shrink with weight N.
 */
const COLUMNS: Array<Array<{ id: PanelId; flex: string }>> = [
  // Col 1: Uptime → Notes → Agents
  [
    { id: 'uptime', flex: '0 0 auto' },
    { id: 'notes', flex: '1 1 0' },
    { id: 'agents', flex: '1 1 0' },
  ],
  // Col 2: Email (fixed half-screen — bottom edge at 50dvh, minus the grid's top
  // padding) → Quick Links (short strip, sized to content) → Calendar (fills rest)
  [
    { id: 'email', flex: '0 0 calc(50dvh - var(--space-6))' },
    { id: 'quicklinks', flex: '0 0 auto' },
    { id: 'calendar', flex: '1 1 0' },
  ],
  // Col 3: Weather (shortened) → Destination (tall hero)
  [
    { id: 'weather', flex: '1 1 0' },
    { id: 'destination', flex: '3 1 0' },
  ],
]

interface DashboardGridProps {
  /** Whether the dashboard load query is in flight (passed down to panels). */
  isLoading?: boolean
}

export function DashboardGrid({ isLoading: _isLoading = false }: DashboardGridProps) {
  return (
    <div className={styles.grid}>
      {COLUMNS.map((column, colIndex) => (
        <div key={colIndex} className={styles.column}>
          {column.map(({ id, flex }) => (
            <PanelMotionWrapper
              key={id}
              staggerIndex={STAGGER_INDEX[id]}
              panelId={id}
              style={{ flex, minHeight: 0 }}
            >
              {PANEL_COMPONENTS[id]}
            </PanelMotionWrapper>
          ))}
        </div>
      ))}
    </div>
  )
}
