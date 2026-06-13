/**
 * DashboardGrid — 3-column bento grid, 100dvh, panel size matrix from UI-SPEC.
 *
 * Maps PANEL_REGISTRY to PanelShell instances with the matching skeleton.
 * Grid layout: col1 = Uptime[1×2] / Agents[1×1]; col2 = Email[1×2] / Notes[1×1];
 *              col3 = Weather[1×1] / Calendar[1×1] / QuickLinks[1×1].
 *
 * All panel wrappers are stable — loading state is passed as a prop, never
 * causes a conditional unmount (Pitfall 4 / D-09: no entrance replay on refetch).
 */
import {
  Activity,
  Bot,
  Calendar,
  Cloud,
  FileText,
  Link,
  Mail,
  type LucideIcon,
} from 'lucide-react'
import { PANEL_REGISTRY } from '@/components/panels/panel-registry'
import { PanelShell } from '@/components/panels/PanelShell'
import { PANEL_SKELETONS } from '@/components/panels/PanelSkeletons'
import { PanelMotionWrapper } from './DashboardShell'
import styles from './DashboardGrid.module.css'

/** Resolve Lucide icon name string to component */
const ICON_MAP: Record<string, LucideIcon> = {
  Activity,
  Mail,
  Cloud,
  Bot,
  FileText,
  Calendar,
  Link,
}

/** CSS module class per panel id (for span-2 on tall panels) */
const PANEL_CLASS_MAP: Record<string, string> = {
  uptime: styles.panelUptime,
  email: styles.panelEmail,
  weather: styles.panelWeather,
  agents: styles.panelAgents,
  notes: styles.panelNotes,
  calendar: styles.panelCalendar,
  quicklinks: styles.panelQuicklinks,
}

interface DashboardGridProps {
  /** Whether the dashboard load query is in flight (passed as prop — not checked here) */
  isLoading?: boolean
}

export function DashboardGrid({ isLoading = false }: DashboardGridProps) {
  return (
    <div className={styles.grid}>
      {PANEL_REGISTRY.map((panel) => {
        const Icon = ICON_MAP[panel.icon]
        const SkeletonComponent = PANEL_SKELETONS[panel.id]
        const panelClass = PANEL_CLASS_MAP[panel.id]

        return (
          <PanelMotionWrapper
            key={panel.id}
            className={panelClass}
            style={{
              gridRow: panel.rowSpan === 2 ? 'span 2' : undefined,
              height: '100%',
            }}
            // data-panel-id accessible for tests and debugging
            // @ts-expect-error motion.div accepts data-* props
            data-panel-id={panel.id}
          >
            <PanelShell
              name={panel.label}
              Icon={Icon}
              isLoading={isLoading}
            >
              {SkeletonComponent ? <SkeletonComponent /> : null}
            </PanelShell>
          </PanelMotionWrapper>
        )
      })}
    </div>
  )
}
