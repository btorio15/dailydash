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
import { motion, useReducedMotion } from 'framer-motion'
import { PANEL_REGISTRY } from '@/components/panels/panel-registry'
import { PanelShell } from '@/components/panels/PanelShell'
import { PANEL_SKELETONS } from '@/components/panels/PanelSkeletons'
import { UptimePanel } from '@/components/panels/UptimePanel'
import { AgentsPanel } from '@/components/panels/AgentsPanel'
import { ProjectNotesPanel } from '@/components/panels/ProjectNotesPanel'
import { EmailPanel } from '@/components/panels/EmailPanel'
import { CalendarPanel } from '@/components/panels/CalendarPanel'
import { WeatherPanel } from '@/components/panels/WeatherPanel'
import { QuickLinksPanel } from '@/components/panels/QuickLinksPanel'
import { PanelMotionWrapper } from './DashboardShell'
import styles from './DashboardGrid.module.css'

/** 40ms stagger between the 7 panels (UI-SPEC Motion Language). The grid IS the
 *  stagger container so staggerChildren reaches each PanelMotionWrapper (its
 *  direct children). Replays on every mount (D-09); reduced-motion → no stagger. */
const STAGGER_DELAY = 0.04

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
  const prefersReducedMotion = useReducedMotion()

  /** Container variant: staggerChildren drives the per-panel entrance delay. */
  const containerVariants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: prefersReducedMotion ? 0 : STAGGER_DELAY,
      },
    },
  }

  return (
    <motion.div
      className={styles.grid}
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      {PANEL_REGISTRY.map((panel) => {
        const Icon = ICON_MAP[panel.icon]
        const SkeletonComponent = PANEL_SKELETONS[panel.id]
        const panelClass = PANEL_CLASS_MAP[panel.id]

        return (
          <PanelMotionWrapper
            key={panel.id}
            className={panelClass}
            style={{
              // Placement (row/col spans) is owned by DashboardGrid.module.css
              // grid-template-areas — see .panelUptime/.panelNotes etc.
              height: '100%',
            }}
            // data-panel-id accessible for tests and debugging
            // @ts-expect-error motion.div accepts data-* props
            data-panel-id={panel.id}
          >
            {panel.id === 'uptime' ? (
              // UptimePanel manages its own PanelShell with live props (onRefresh,
              // isFetching, lastFetchedAt, statusDot) — it does not use the generic shell.
              <UptimePanel />
            ) : panel.id === 'agents' ? (
              // AgentsPanel manages its own PanelShell with live props — same pattern.
              <AgentsPanel />
            ) : panel.id === 'notes' ? (
              // ProjectNotesPanel manages its own PanelShell with live props — same pattern.
              <ProjectNotesPanel />
            ) : panel.id === 'email' ? (
              // EmailPanel manages its own PanelShell with live props — same pattern.
              <EmailPanel />
            ) : panel.id === 'calendar' ? (
              // CalendarPanel manages its own PanelShell with live props — same pattern.
              <CalendarPanel />
            ) : panel.id === 'weather' ? (
              // WeatherPanel manages its own PanelShell with live props — same pattern.
              <WeatherPanel />
            ) : panel.id === 'quicklinks' ? (
              // QuickLinksPanel manages its own PanelShell with live props — same pattern.
              <QuickLinksPanel />
            ) : (
              <PanelShell
                name={panel.label}
                Icon={Icon}
                isLoading={isLoading}
              >
                {SkeletonComponent ? <SkeletonComponent /> : null}
              </PanelShell>
            )}
          </PanelMotionWrapper>
        )
      })}
    </motion.div>
  )
}
