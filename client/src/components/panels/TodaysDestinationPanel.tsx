/**
 * TodaysDestinationPanel — full-bleed postcard for today's Obsidian vault destination.
 *
 * Renders all 6 panel states per 06-UI-SPEC.md:
 *   1. Loading (initial fetch) — .shimmer skeleton
 *   2. Refresh (background refetch, data present) — 60% opacity transition
 *   3. Error (isError or resp.error non-null) — AlertCircle + "Retry Connection" button
 *   4. Empty (data===null && error===null) — "Today's pick is brewing"
 *   5. Populated with image (imageAvailable:true) — full-bleed hero postcard
 *   6. Populated without image (imageAvailable:false) — text-only card
 *
 * PanelShell is NEVER conditionally unmounted (CONTEXT D-09).
 * All colors via CSS custom properties — exceptions are the documented scrim/overlay
 * oklch constants (intentional image-layer constants per 06-UI-SPEC.md § Color).
 * Never uses dangerouslySetInnerHTML — city/country/hook rendered as React text children.
 * T-06-05: React auto-escapes vault-sourced strings.
 */
import { MapPin, AlertCircle } from 'lucide-react'
import { useDestination } from '@/lib/api'
import type { DestinationData } from '@/lib/api'
import { PanelShell } from './PanelShell'
import { Button } from '@/components/ui/button'

// ─── Loading skeleton (State 1) ───────────────────────────────────────────────

function LoadingSkeleton() {
  return (
    <div
      className="shimmer"
      style={{
        height: '100%',
        borderRadius: 'var(--radius)',
      }}
    />
  )
}

// ─── Error state (State 3) ────────────────────────────────────────────────────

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
        Could not load destination
      </p>
      <p
        style={{
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
          margin: 0,
        }}
      >
        Check your vault config, then retry.
      </p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Retry Connection
      </Button>
    </div>
  )
}

// ─── Empty state (State 4) ────────────────────────────────────────────────────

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
      <MapPin
        style={{
          width: '30px',
          height: '30px',
          color: 'var(--muted-foreground)',
          opacity: 0.55,
          flexShrink: 0,
        }}
        aria-hidden="true"
      />
      <p
        style={{
          fontSize: 'var(--text-body)',
          fontWeight: 700,
          color: 'var(--foreground)',
          margin: 0,
        }}
      >
        Today's pick is brewing
      </p>
      <p
        style={{
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
          margin: 0,
          lineHeight: 1.45,
          maxWidth: '200px',
        }}
      >
        The overnight agent hasn't dropped a destination yet. Check back this morning.
      </p>
    </div>
  )
}

// ─── Hero postcard layout (State 5, imageAvailable:true) ─────────────────────

/**
 * Full-bleed postcard layout.
 *
 * Rendered inside PanelShell's `bleed` layer (absolute, inset:0, no padding), so
 * this simply fills its container — the image bleeds edge-to-edge across the whole
 * card, behind the overlaid header. The top scrim keeps the header legible.
 *
 * Scrim and overlay oklch values are intentional image-layer constants per
 * 06-UI-SPEC.md § Color — NOT theme tokens.
 */
function HeroImageLayout({ destination }: { destination: DestinationData }) {
  const altText = `${destination.city}, ${destination.country} — today's travel destination`

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
      }}
    >
      {/* Hero image — fills the card edge-to-edge */}
      <img
        src="/api/destination/image"
        alt={altText}
        loading="lazy"
        decoding="async"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: 'center',
          zIndex: 0,
        }}
      />

      {/* Top scrim — keeps PanelShell header legible over the hero photo */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '90px',
          background: 'linear-gradient(to bottom, oklch(0 0 0 / 0.55), transparent)',
          zIndex: 1,
          pointerEvents: 'none',
        }}
      />

      {/* Bottom scrim — anchors city/country/hook text overlay */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: '62%',
          background:
            'linear-gradient(to top, oklch(0.08 0.01 264 / 0.92) 22%, oklch(0.08 0.01 264 / 0.55) 55%, transparent)',
          zIndex: 1,
          pointerEvents: 'none',
        }}
      />

      {/* Text overlay — city/country/hook pinned to bottom */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 2,
          padding: `0 var(--space-4) var(--space-6) var(--space-4)`,
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)',
        }}
      >
        {/* City / Country line */}
        <span
          style={{
            fontSize: 'var(--text-display)',
            fontWeight: 700,
            letterSpacing: '-0.01em',
            color: '#ffffff',
            lineHeight: 1.15,
          }}
        >
          {destination.city}
          <span
            style={{
              fontWeight: 400,
              color: 'oklch(0.92 0 0 / 0.82)',
            }}
          >
            , {destination.country}
          </span>
        </span>

        {/* Hook — 3-line clamp */}
        <span
          style={{
            fontSize: 'var(--text-body)',
            fontWeight: 400,
            lineHeight: 1.5,
            color: 'oklch(0.95 0 0 / 0.9)',
            display: '-webkit-box',
            WebkitLineClamp: 3,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {destination.hook}
        </span>
      </div>
    </div>
  )
}

// ─── Text-only fallback layout (State 6, imageAvailable:false) ───────────────

/**
 * Degraded text card — no image, no scrims.
 * Restores the --space-4 padding that the hero layout would negate.
 * Uses standard theme tokens for all colors.
 */
function TextOnlyLayout({ destination }: { destination: DestinationData }) {
  return (
    <div
      style={{
        padding: 'var(--space-4)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-2)',
        height: '100%',
      }}
    >
      {/* City / Country line — standard card tokens */}
      <span
        style={{
          fontSize: 'var(--text-display)',
          fontWeight: 700,
          letterSpacing: '-0.01em',
          color: 'var(--card-foreground)',
          lineHeight: 1.15,
        }}
      >
        {destination.city}
        <span
          style={{
            fontWeight: 400,
            color: 'var(--muted-foreground)',
          }}
        >
          , {destination.country}
        </span>
      </span>

      {/* Hook — 4-line clamp (more room in text-only mode) */}
      <span
        style={{
          fontSize: 'var(--text-body)',
          fontWeight: 400,
          lineHeight: 1.5,
          color: 'var(--muted-foreground)',
          display: '-webkit-box',
          WebkitLineClamp: 4,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}
      >
        {destination.hook}
      </span>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export function TodaysDestinationPanel() {
  const { data: resp, isLoading, isFetching, isError, refetch } = useDestination()

  const destination = resp?.data ?? null
  const lastFetchedAt = resp?.lastFetchedAt ?? null

  // hasData: only true when not loading AND we have a non-null destination
  const hasData = !isLoading && destination !== null
  // State 2 (refresh): fade content to 60% opacity during background refetch
  const contentOpacity = isFetching && hasData ? 0.6 : 1
  // Full-bleed postcard ONLY for the populated-with-image state (State 5).
  // Loading/error/empty/text-only keep the normal padded shell + caption.
  const isBleed = hasData && destination?.imageAvailable === true

  return (
    <PanelShell
      name="TODAY'S DESTINATION"
      Icon={MapPin}
      refreshLabel="Refresh destination"
      isLoading={isLoading}
      isFetching={isFetching}
      onRefresh={() => refetch()}
      lastFetchedAt={lastFetchedAt}
      statusDot="unknown"
      bleed={isBleed}
    >
      {/* State 1: Initial load — show shimmer skeleton */}
      {isLoading ? (
        <LoadingSkeleton />
      ) : (
        <div
          style={{
            height: '100%',
            transition: 'opacity 150ms ease-out',
            opacity: contentOpacity,
          }}
        >
          {/* State 3: Error (query error OR envelope error field) */}
          {(isError || resp?.error) ? (
            <ErrorBlock onRetry={() => refetch()} />
          ) : /* State 4: Empty — data is null but no error */
          destination === null ? (
            <EmptyBlock />
          ) : /* State 5: Populated with hero image */
          destination.imageAvailable ? (
            <HeroImageLayout destination={destination} />
          ) : (
            /* State 6: Populated without image — text-only fallback */
            <TextOnlyLayout destination={destination} />
          )}
        </div>
      )}
    </PanelShell>
  )
}
