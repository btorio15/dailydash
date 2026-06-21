/**
 * PanelShell — the panel shell anatomy component.
 * Implements UI-SPEC "Panel Shell Anatomy" exactly:
 *   - shadcn Card with border, bg-card, shadow-panel
 *   - CardHeader: 36px tall, --space-2 padding, Lucide icon + h2 name (ALL CAPS,
 *     weight 600, letter-spacing 0.06em), refresh icon button (36x36 touch target)
 *   - CardContent: --space-2 padding, renders children (skeleton or live data)
 *   - Caption row: --text-label, --muted-foreground, "Updated just now" + status dot
 *
 * No hard-coded hex. All colors/spacing via CSS custom properties.
 */
import { useEffect, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { RefreshCw } from 'lucide-react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { formatLastUpdated } from '@/lib/format'

interface PanelShellProps {
  /** Panel name rendered as ALL CAPS in the header */
  name: string
  /** Lucide icon component for the panel header */
  Icon: LucideIcon
  /** aria-label for the refresh button */
  refreshLabel?: string
  /** Panel content area — shimmer skeleton or live data */
  children: React.ReactNode
  /** Whether data is currently loading (passed as prop, not checked here to avoid re-mount) */
  isLoading?: boolean
  /** Whether a background refetch is in progress — drives RefreshIcon spin */
  isFetching?: boolean
  /** Callback invoked when the refresh button is clicked */
  onRefresh?: () => void
  /** ISO 8601 timestamp of the last successful fetch — drives caption "Updated Nm ago" */
  lastFetchedAt?: string | null
  /**
   * Overall health status for the caption dot color.
   * 'primary' maps to var(--primary) — used by Email/Calendar panels for the
   * "authenticated and active" attention dot (PATTERNS § PanelShell statusDot Limitation Note).
   */
  statusDot?: 'up' | 'down' | 'paused' | 'unknown' | 'primary'
  /**
   * Optional badge node rendered in the CardHeader between the h2 panel name and
   * the refresh icon button. D-08: "Position: Right of the h2 panel name, left of
   * the refresh icon button". Safe no-op when omitted — does not affect other panels.
   */
  headerBadge?: React.ReactNode
  /**
   * When set (non-undefined), the caption left span renders this string instead of
   * formatLastUpdated(lastFetchedAt). Used by EmailPanel for the capped caption
   * "~25 shown · {N} unread total". Safe no-op when omitted.
   */
  captionOverride?: string
  /**
   * Full-bleed mode (TodaysDestinationPanel postcard, 06-UI-SPEC.md variant A).
   * When true, `children` fill the ENTIRE card behind the chrome: the header
   * becomes a transparent overlay with light text (legible over the child's own
   * top scrim) and the caption row is omitted. Default false — purely additive,
   * leaves all other panels' rendering unchanged.
   */
  bleed?: boolean
  /**
   * When true (and not bleed), the bottom caption row is omitted. Used by
   * QuickLinksPanel, whose data is static config with no meaningful "Updated" time.
   * Default false — purely additive, no effect on other panels.
   */
  hideCaption?: boolean
}

export function PanelShell({
  name,
  Icon,
  refreshLabel,
  children,
  isFetching,
  onRefresh,
  lastFetchedAt,
  statusDot,
  headerBadge,
  captionOverride,
  bleed = false,
  hideCaption = false,
}: PanelShellProps) {
  // In bleed mode the chrome sits over the child's dark top scrim, so icon / name /
  // refresh switch to a light constant for legibility regardless of theme. This is an
  // intentional image-layer constant (06-UI-SPEC.md § Color), like the scrims.
  const chromeColor = bleed ? 'oklch(0.97 0 0 / 0.92)' : undefined
  // Compact chrome for every normal panel; the bleed (destination postcard) header
  // keeps its original larger dims.
  const compact = !bleed
  const headerMinHeight = compact ? '28px' : '36px'
  const headerPadding = compact ? 'var(--space-1) var(--space-2)' : 'var(--space-2)'
  const nameFontSize = compact ? 'var(--text-label)' : 'var(--text-heading)'
  const panelIconSize = compact ? '13px' : '16px'
  const refreshBtnSize = compact ? '26px' : '36px'
  const refreshIconSize = compact ? '12px' : '14px'
  // Re-render on an interval so the relative "Updated Nm ago" caption stays live
  // between data fetches. Without this the caption is frozen at its last render and
  // shows a stale age whenever polling pauses (backgrounded tab, transient errors).
  const [, forceTick] = useState(0)
  useEffect(() => {
    if (!lastFetchedAt) return
    const id = setInterval(() => forceTick((n) => n + 1), 15_000)
    return () => clearInterval(id)
  }, [lastFetchedAt])

  return (
    <Card
      style={{
        border: '1px solid var(--border)',
        background: 'var(--card)',
        boxShadow: 'var(--shadow-panel)',
        borderRadius: 'var(--radius)',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        overflow: 'hidden',
        minHeight: 0,
        position: 'relative',
      }}
    >
      {/* Bleed mode: children fill the ENTIRE card behind the chrome (zIndex 0). */}
      {bleed && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 0 }}>{children}</div>
      )}

      {/* Header: compact for normal panels, original dims for the bleed postcard */}
      <CardHeader
        style={{
          padding: headerPadding,
          minHeight: headerMinHeight,
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 'var(--space-2)',
          borderBottom: bleed ? 'none' : '1px solid var(--border)',
          background: bleed
            ? 'transparent'
            : 'color-mix(in oklch, var(--card) 85%, var(--muted) 15%)',
          flexShrink: 0,
          position: 'relative',
          zIndex: 2,
        }}
      >
        {/* Panel icon — 16px in bleed, 13px compact */}
        <Icon
          style={{
            width: panelIconSize,
            height: panelIconSize,
            color: chromeColor ?? 'var(--muted-foreground)',
            flexShrink: 0,
          }}
          aria-hidden="true"
        />

        {/* Panel name as h2 — ALL CAPS, weight 600, 0.06em tracking (non-negotiable trio) */}
        <h2
          style={{
            fontSize: nameFontSize,
            fontWeight: 600,
            letterSpacing: '0.06em',
            color: chromeColor ?? 'var(--card-foreground)',
            textTransform: 'uppercase',
            margin: 0,
            flex: 1,
            lineHeight: 1.3,
          }}
        >
          {name}
        </h2>

        {/* Optional header badge slot — D-08: right of h2, left of refresh button */}
        {headerBadge}

        {/* Refresh icon button: 36x36 touch target, hover color -> --primary */}
        <button
          aria-label={refreshLabel ?? `Refresh ${name}`}
          onClick={onRefresh}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: refreshBtnSize,
            minHeight: refreshBtnSize,
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            color: chromeColor ?? 'var(--muted-foreground)',
            borderRadius: 'var(--radius-sm)',
            padding: 'var(--space-1)',
            transition: 'color 150ms ease-out',
            flexShrink: 0,
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = 'var(--primary)'
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = chromeColor ?? 'var(--muted-foreground)'
          }}
        >
          <RefreshCw
            style={{
              width: refreshIconSize,
              height: refreshIconSize,
              animation: isFetching ? 'spin 1s linear infinite' : 'none',
            }}
            aria-hidden="true"
          />
        </button>
      </CardHeader>

      {/* Bleed mode: spacer keeps the header pinned to the top; the absolute
          children layer (above) fills the rest. No CardContent/caption in bleed. */}
      {bleed && <div style={{ flex: 1 }} />}

      {/* Content area: --space-2 padding, flex-grow to fill available space */}
      {!bleed && (
        <CardContent
          style={{
            padding: 'var(--space-2)',
            flex: 1,
            overflow: 'hidden',
            minHeight: 0,
          }}
        >
          {children}
        </CardContent>
      )}

      {/* Caption row: --text-label, --muted-foreground (omitted via hideCaption, e.g. Quick Links) */}
      {!bleed && !hideCaption && (
        <div
        style={{
          padding: `0 var(--space-2) var(--space-2) var(--space-2)`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-1)',
          flexShrink: 0,
        }}
      >
        <span
          style={{
            fontSize: 'var(--text-label)',
            color: 'var(--muted-foreground)',
            lineHeight: 1.4,
          }}
        >
          {captionOverride !== undefined
            ? captionOverride
            : formatLastUpdated(lastFetchedAt ?? null)}
        </span>
        {/* Status dot */}
        <span
          aria-label={`Panel status: ${statusDot ?? 'unknown'}`}
          style={{
            display: 'inline-block',
            width: '6px',
            height: '6px',
            borderRadius: 'var(--radius-full)',
            // 'primary' maps directly to var(--primary) — the status token map
            // does not have a --status-primary entry (Wave 0 design decision).
            background:
              statusDot === 'primary'
                ? 'var(--primary)'
                : `var(--status-${statusDot ?? 'unknown'})`,
            flexShrink: 0,
          }}
        />
        </div>
      )}
    </Card>
  )
}
