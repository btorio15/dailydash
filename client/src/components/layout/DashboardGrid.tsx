/**
 * DashboardGrid — 3-column bento layout, 100dvh.
 *
 * Each column is an independent flex stack so panels can size to their content:
 *   col1 = Uptime (auto height — grows/shrinks to fit the monitor count) over
 *          Notes (flex:1 — takes the remaining column height, no forced scroll)
 *   col2 = Email (flex:2 — tall) over Calendar (flex:1)
 *   col3 = Weather / Agents / QuickLinks (flex:1 each)
 *
 * CSS grid can't size rows independently per column, so the columns are flex
 * stacks. The entrance stagger is preserved via an explicit per-panel delay
 * (PanelMotionWrapper staggerIndex) since panels are no longer direct children
 * of a single stagger container.
 *
 * All panel wrappers are stable — loading state is passed as a prop, never a
 * conditional unmount (D-09: no entrance replay on refetch).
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
  [
    { id: 'uptime', flex: '0 0 auto' },
    { id: 'notes', flex: '1 1 0' },
  ],
  [
    { id: 'email', flex: '2 1 0' },
    { id: 'calendar', flex: '1 1 0' },
  ],
  [
    { id: 'weather', flex: '1 1 0' },
    { id: 'agents', flex: '1 1 0' },
    { id: 'quicklinks', flex: '1 1 0' },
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
