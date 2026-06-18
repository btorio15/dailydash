/**
 * DashboardShell — Framer Motion stagger container.
 *
 * Implements UI-SPEC "Entrance Animation":
 *   - opacity 0→1, y 8→0 per panel
 *   - 200ms duration, ease-out [0,0,0.2,1] cubic-bezier
 *   - 40ms stagger between each of the 7 panels
 *   - Replays on every dashboard mount (per-mount AnimatePresence)
 *   - Does NOT replay on data refetch (RESEARCH Pitfall 4):
 *     This component never early-returns on query state — loading is passed
 *     as a prop downward; the motion.div wrapper never unmounts on refetch.
 *
 * Accessibility: useReducedMotion() → all durations 0, stagger 0 (UI-SPEC A11y).
 *
 * Source: RESEARCH Pattern 6, UI-SPEC "Motion Language -> Entrance Animation"
 */
import { motion, useReducedMotion } from 'framer-motion'

/** 40ms stagger between panels (UI-SPEC) */
const STAGGER_DELAY = 0.04

/** 200ms per-panel entrance duration (UI-SPEC) */
const PANEL_DURATION = 0.2

/** ease-out cubic-bezier per UI-SPEC */
const EASE_OUT: [number, number, number, number] = [0, 0, 0.2, 1]

interface DashboardShellProps {
  children: React.ReactNode
}

export function DashboardShell({ children }: DashboardShellProps) {
  const prefersReducedMotion = useReducedMotion()

  /** Container variant: staggerChildren drives the per-panel delay */
  const containerVariants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: prefersReducedMotion ? 0 : STAGGER_DELAY,
      },
    },
  }

  /**
   * Panel variant: each panel wrapped in motion.div with this variant.
   * When reduced motion: all values at rest (opacity 1, y 0, duration 0).
   */
  const panelVariants = {
    hidden: {
      opacity: 0,
      y: prefersReducedMotion ? 0 : 8,
    },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: prefersReducedMotion ? 0 : PANEL_DURATION,
        ease: EASE_OUT,
      },
    },
  }

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      style={{ height: '100%', width: '100%' }}
    >
      {/*
       * Each direct child (a panel wrapper from DashboardGrid) is wrapped in a
       * motion.div that picks up panelVariants from the parent stagger container.
       * The motion.div is stable: it never unmounts on TanStack Query state
       * changes (loading/refetch) because the parent DashboardGrid passes loading
       * as a prop to PanelShell — no conditional return that would unmount this
       * wrapper (Pitfall 4).
       */}
      {children}
    </motion.div>
  )
}

/**
 * PanelMotionWrapper — wraps a single panel in a motion.div that uses
 * panelVariants inherited from the DashboardShell container.
 * Export this for DashboardGrid to use per-panel.
 */
export function PanelMotionWrapper({
  children,
  style,
  className,
  staggerIndex = 0,
  panelId,
}: {
  children: React.ReactNode
  style?: React.CSSProperties
  className?: string
  /** Panel's position in the entrance stagger (0-based). Drives an explicit
   *  per-panel delay so the stagger works regardless of DOM nesting (the panels
   *  are nested inside column wrappers, so parent `staggerChildren` no longer
   *  reaches them — each wrapper self-animates with its own delay instead). */
  staggerIndex?: number
  /** Rendered as data-panel-id on the wrapper (tests + debugging). */
  panelId?: string
}) {
  const prefersReducedMotion = useReducedMotion()

  const panelVariants = {
    hidden: {
      opacity: 0,
      y: prefersReducedMotion ? 0 : 8,
    },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: prefersReducedMotion ? 0 : PANEL_DURATION,
        delay: prefersReducedMotion ? 0 : staggerIndex * STAGGER_DELAY,
        ease: EASE_OUT,
      },
    },
  }

  return (
    <motion.div
      variants={panelVariants}
      initial="hidden"
      animate="visible"
      className={className}
      style={{ minHeight: 0, ...style }}
      data-panel-id={panelId}
    >
      {children}
    </motion.div>
  )
}
