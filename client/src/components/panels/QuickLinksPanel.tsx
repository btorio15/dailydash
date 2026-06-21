/**
 * QuickLinksPanel — configurable icon-only quick-link tiles.
 *
 * Reads quickLinks from GET /api/config (via useConfig).
 * Renders a 4-column icon grid (D-08) with:
 *   - Icon resolution: config Lucide icon name → favicon (http(s)) → monogram (D-07)
 *   - Hover label via Radix Tooltip (D-06)
 *   - http(s) links: target="_blank" rel="noopener noreferrer" (D-09)
 *   - App-scheme links: bare href, no target (D-09, Pitfall 6)
 *   - Empty state hint with config path + shape (D-13)
 *
 * CSS-VARIABLE TOKENS ONLY — no hex, no Tailwind color utilities (D-14).
 * T-05-06: favicon src uses new URL(link.url).hostname only — never the raw url.
 */
import * as LucideIcons from 'lucide-react'
import { Link, AlertCircle } from 'lucide-react'
import { useConfig } from '@/lib/api'
import type { QuickLink } from '@/lib/api'
import { PanelShell } from './PanelShell'
import { QuickLinksSkeleton } from './PanelSkeletons'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

// ─── URL scheme helper ────────────────────────────────────────────────────────

/** True for http:// and https:// links; false for custom app schemes. */
const isWebUrl = (url: string): boolean => /^https?:\/\//i.test(url)

// ─── Lucide icon name → component resolution ─────────────────────────────────

/** Resolve a config icon name string to a Lucide component, if valid. */
function resolveLucideIcon(iconName: string): React.FC<{ style?: React.CSSProperties; 'aria-hidden'?: boolean }> | null {
  const component = (LucideIcons as Record<string, unknown>)[iconName]
  // Lucide icons are forwardRef components — `typeof` is "object" (with a
  // react.forward_ref `$$typeof`), not "function". Accept either form so config
  // icon names like "Music"/"Gamepad2" resolve instead of falling to monogram (D-07).
  const isRenderable =
    typeof component === 'function' ||
    (typeof component === 'object' && component !== null && '$$typeof' in component)
  if (isRenderable) {
    return component as React.FC<{ style?: React.CSSProperties; 'aria-hidden'?: boolean }>
  }
  return null
}

// ─── Monogram fallback ────────────────────────────────────────────────────────

/** First-letter monogram — renders the uppercased first character of the label. */
function Monogram({ label }: { label: string }) {
  const letter = label.trim()[0]?.toUpperCase() ?? '?'
  return (
    <span
      aria-hidden={true}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '32px',
        height: '32px',
        borderRadius: 'var(--radius-sm)',
        background: 'var(--muted)',
        color: 'var(--muted-foreground)',
        fontSize: 'var(--text-body)',
        fontWeight: 600,
        lineHeight: 1,
        flexShrink: 0,
      }}
    >
      {letter}
    </span>
  )
}

// ─── Favicon image with monogram fallback ─────────────────────────────────────

/** Google S2 favicon — hostname only (T-05-06). Falls back to Monogram on error. */
function FaviconIcon({ url, label }: { url: string; label: string }) {
  let hostname: string
  try {
    hostname = new URL(url).hostname
  } catch {
    return <Monogram label={label} />
  }
  const faviconSrc = `https://www.google.com/s2/favicons?domain=${hostname}&sz=32`

  return (
    <img
      src={faviconSrc}
      alt=""
      aria-hidden={true}
      style={{ height: '55%', width: 'auto', maxHeight: '2rem', maxWidth: '55%', flexShrink: 0, borderRadius: 'var(--radius-sm)' }}
      onError={(e) => {
        // Replace broken img with monogram sibling — hide the img first
        const img = e.currentTarget
        img.style.display = 'none'
        // Insert monogram into the parent (LinkTile icon slot)
        const parent = img.parentElement
        if (parent) {
          const span = document.createElement('span')
          span.setAttribute('aria-hidden', 'true')
          span.textContent = label.trim()[0]?.toUpperCase() ?? '?'
          Object.assign(span.style, {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '28px',
            height: '28px',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--muted)',
            color: 'var(--muted-foreground)',
            fontSize: 'var(--text-body)',
            fontWeight: '600',
            lineHeight: '1',
            flexShrink: '0',
          })
          parent.appendChild(span)
        }
      }}
    />
  )
}

// ─── Icon resolver (D-07): config Lucide icon > favicon > monogram ────────────

function LinkIcon({ link }: { link: QuickLink }) {
  // Priority 1: explicit Lucide icon name from config.
  // Sized as a fraction of the tile (height: 55%) so the glyph scales with the
  // panel/tile rather than a fixed px — capped so it stays tidy on large displays.
  if (link.icon) {
    const LucideIcon = resolveLucideIcon(link.icon)
    if (LucideIcon) {
      return (
        <LucideIcon
          style={{ height: '55%', width: 'auto', maxHeight: '2.25rem', maxWidth: '55%', flexShrink: 0 }}
          aria-hidden={true}
        />
      )
    }
  }

  // Priority 2: favicon (http(s) links only — T-05-06 uses hostname only)
  if (isWebUrl(link.url)) {
    return <FaviconIcon url={link.url} label={link.label} />
  }

  // Priority 3: monogram fallback
  return <Monogram label={link.label} />
}

// ─── Link tile ─────────────────────────────────────────────────────────────────

function LinkTile({ link }: { link: QuickLink }) {
  const web = isWebUrl(link.url)

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <a
          href={link.url}
          {...(web ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          // No window.open — bare href lets macOS protocol handler dispatch app links (Pitfall 6)
          aria-label={link.label}
          role="link"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            height: '100%',
            minWidth: 0,
            minHeight: 0,
            overflow: 'hidden',
            borderRadius: 'var(--radius-sm)',
            textDecoration: 'none',
            background: 'var(--muted)',
            color: 'var(--foreground)',
            transition: 'background 120ms ease-out',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'var(--accent)'
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'var(--muted)'
          }}
        >
          <LinkIcon link={link} />
        </a>
      </TooltipTrigger>
      <TooltipContent>{link.label}</TooltipContent>
    </Tooltip>
  )
}

// ─── Error block ──────────────────────────────────────────────────────────────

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
        aria-hidden={true}
      />
      <p
        style={{
          fontSize: 'var(--text-body)',
          fontWeight: 400,
          color: 'var(--foreground)',
          margin: 0,
        }}
      >
        Could not load QUICK LINKS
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

// ─── Empty block (D-13) ───────────────────────────────────────────────────────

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
      <Link
        style={{ width: '16px', height: '16px', color: 'var(--muted-foreground)', flexShrink: 0 }}
        aria-hidden={true}
      />
      <p
        style={{
          fontSize: 'var(--text-body)',
          fontWeight: 400,
          color: 'var(--foreground)',
          margin: 0,
        }}
      >
        No quick links configured
      </p>
      <p
        style={{
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
          margin: 0,
          maxWidth: '200px',
        }}
      >
        Add links to ~/.config/dailydash/config.json as{' '}
        {'{ label, url, icon? }'}
      </p>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

/**
 * QuickLinksPanel — renders a 4-column grid of icon-only link tiles from config.
 *
 * States:
 *   1. Loading — QuickLinksSkeleton
 *   2. Error / no data — ErrorBlock + Retry Connection
 *   3. Empty — EmptyBlock with D-13 hint
 *   4. Populated — 4-column LinkTile grid (D-08)
 */
export function QuickLinksPanel() {
  const { data: config, isLoading, isFetching, isError, refetch } = useConfig()

  const links = config?.quickLinks ?? []
  const statusDot: 'primary' | 'unknown' = links.length > 0 ? 'primary' : 'unknown'

  // Mirror the content-fade pattern from Calendar/Agents/Weather panels:
  // fade content to 60% during manual refresh (isFetching while data is present).
  const hasData = !isLoading && config != null
  const contentOpacity = isFetching && hasData ? 0.6 : 1

  return (
    <PanelShell
      name="QUICK LINKS"
      Icon={Link}
      refreshLabel="Refresh QUICK LINKS"
      isLoading={isLoading}
      isFetching={isFetching}
      onRefresh={() => void refetch()}
      lastFetchedAt={null}
      statusDot={statusDot}
      hideCaption
    >
      {isLoading ? (
        <QuickLinksSkeleton />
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
          {isError || !config ? (
            <ErrorBlock onRetry={() => void refetch()} />
          ) : links.length === 0 ? (
            <EmptyBlock />
          ) : (
            // D-08: 4-column grid that fills the panel — rows divide the available
            // height (grid-auto-rows: 1fr) so all tiles always fit with no scroll,
            // scaling with the panel size.
            <TooltipProvider delayDuration={150}>
              <div
                role="list"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gridAutoRows: '1fr',
                  gap: 'var(--space-2)',
                  flex: 1,
                  minHeight: 0,
                }}
              >
                {links.map((link) => (
                  <LinkTile key={link.url} link={link} />
                ))}
              </div>
            </TooltipProvider>
          )}
        </div>
      )}
    </PanelShell>
  )
}
