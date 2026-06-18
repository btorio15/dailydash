/**
 * WeatherPanel.tsx — Weather panel: current conditions + today hi/lo + ~12h hourly strip.
 *
 * Data: useWeather() → GET /api/weather (BFF: ip-api → open-meteo, 10-min TTL)
 * Icons: WMO code → Lucide icon (client-side presentational transform per ARCH MAP)
 * Styling: CSS-variable tokens only — no hex, no Tailwind color utilities (D-14)
 *
 * States: loading → WeatherSkeleton | error → ErrorBlock + Retry | populated → forecast
 * Error: "Could not load WEATHER" + "Retry Connection" (D-05 — no hardcoded-city fallback)
 *
 * Layout (populated state): flex column with space-between so panel fills height top→bottom:
 *   1. Location label (muted, omitted when null)
 *   2. Current block: big temp + condition icon/label + "Feels like" + H/L
 *   3. Detail row: Humidity · Wind · Precip chips
 *   4. Hourly strip (12h, horizontal scroll)
 */
import {
  AlertCircle,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudHail,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  MapPin,
  Sun,
  Umbrella,
  Wind,
  type LucideIcon,
} from 'lucide-react'
import { useState, useEffect } from 'react'
import { useWeather } from '@/lib/api'
import { PanelShell } from './PanelShell'
import { WeatherSkeleton } from './PanelSkeletons'
import { Button } from '@/components/ui/button'
import { FitToBox } from '@/components/layout/FitToBox'

// ─── WMO code → icon + label mapping ─────────────────────────────────────────
// Source: open-meteo.com/en/docs WMO table (VERIFIED)
// Icons mapped per 05-RESEARCH.md WMO table

const ICON_MAP: Record<string, LucideIcon> = {
  Sun,
  CloudSun,
  Cloud,
  CloudFog,
  CloudDrizzle,
  CloudHail,
  CloudRain,
  CloudSnow,
  CloudLightning,
}

const WMO_CODES: Record<number, { label: string; icon: string }> = {
  0:  { label: 'Clear sky',                    icon: 'Sun' },
  1:  { label: 'Mainly clear',                 icon: 'Sun' },
  2:  { label: 'Partly cloudy',                icon: 'CloudSun' },
  3:  { label: 'Overcast',                     icon: 'Cloud' },
  45: { label: 'Fog',                          icon: 'CloudFog' },
  48: { label: 'Rime fog',                     icon: 'CloudFog' },
  51: { label: 'Light drizzle',                icon: 'CloudDrizzle' },
  53: { label: 'Drizzle',                      icon: 'CloudDrizzle' },
  55: { label: 'Dense drizzle',                icon: 'CloudDrizzle' },
  56: { label: 'Freezing drizzle',             icon: 'CloudHail' },
  57: { label: 'Heavy freezing drizzle',       icon: 'CloudHail' },
  61: { label: 'Light rain',                   icon: 'CloudRain' },
  63: { label: 'Rain',                         icon: 'CloudRain' },
  65: { label: 'Heavy rain',                   icon: 'CloudRain' },
  66: { label: 'Freezing rain',                icon: 'CloudHail' },
  67: { label: 'Heavy freezing rain',          icon: 'CloudHail' },
  71: { label: 'Light snow',                   icon: 'CloudSnow' },
  73: { label: 'Snow',                         icon: 'CloudSnow' },
  75: { label: 'Heavy snow',                   icon: 'CloudSnow' },
  77: { label: 'Snow grains',                  icon: 'CloudSnow' },
  80: { label: 'Light showers',                icon: 'CloudRain' },
  81: { label: 'Showers',                      icon: 'CloudRain' },
  82: { label: 'Violent showers',              icon: 'CloudRain' },
  85: { label: 'Snow showers',                 icon: 'CloudSnow' },
  86: { label: 'Heavy snow showers',           icon: 'CloudSnow' },
  95: { label: 'Thunderstorm',                 icon: 'CloudLightning' },
  96: { label: 'Thunderstorm w/ hail',         icon: 'CloudLightning' },
  99: { label: 'Thunderstorm w/ heavy hail',   icon: 'CloudLightning' },
}

function getCondition(code: number): { label: string; Icon: LucideIcon } {
  const entry = WMO_CODES[code] ?? { label: 'Unknown', icon: 'Cloud' }
  const Icon = ICON_MAP[entry.icon] ?? Cloud
  return { label: entry.label, Icon }
}

// ─── Hour formatting ─────────────────────────────────────────────────────────

/**
 * Format an hourly time string like "2026-06-17T10:00" to a short hour label.
 * Returns "10 AM", "2 PM", etc. Parses as local time (no Z suffix — open-meteo
 * returns local time strings).
 */
function formatHour(timeStr: string): string {
  // open-meteo hourly times are local time without timezone suffix
  // Use Date constructor treating as local time by appending no Z
  const [datePart, timePart] = timeStr.split('T')
  if (!timePart) return timeStr
  const [hoursStr] = timePart.split(':')
  const hours = parseInt(hoursStr, 10)
  if (isNaN(hours)) return timeStr
  if (hours === 0) return '12 AM'
  if (hours === 12) return '12 PM'
  if (hours < 12) return `${hours} AM`
  return `${hours - 12} PM`
}

// ─── ErrorBlock ───────────────────────────────────────────────────────────────

/** State: non-auth error — with Retry button, no city fallback (D-05) */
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
        Could not load WEATHER
      </p>
      <p
        style={{
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
          margin: 0,
        }}
      >
        Check network connection, then retry.
      </p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Retry Connection
      </Button>
    </div>
  )
}

// ─── WeatherPanel ─────────────────────────────────────────────────────────────

export function WeatherPanel() {
  const { data: resp, isLoading, isFetching, isError, refetch } = useWeather()

  const current = resp?.data?.current ?? null
  const daily = resp?.data?.daily ?? null
  const hourly = resp?.data?.hourly ?? []
  const location = resp?.data?.location ?? null
  const lastFetchedAt = resp?.lastFetchedAt ?? null
  const responseError = resp?.error ?? null

  // statusDot: primary when data populated, down on error, unknown otherwise
  const statusDot: 'primary' | 'unknown' | 'down' =
    responseError ? 'down' : current ? 'primary' : 'unknown'

  const hasData = !isLoading && resp?.data != null && current != null
  const contentOpacity = isFetching && hasData ? 0.6 : 1

  // Live local clock shown top-left (updates each minute)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])
  const timeLabel = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

  return (
    <PanelShell
      name="WEATHER"
      Icon={Cloud}
      refreshLabel="Refresh WEATHER"
      isLoading={isLoading}
      isFetching={isFetching}
      onRefresh={() => { void refetch() }}
      lastFetchedAt={lastFetchedAt}
      statusDot={statusDot}
    >
      {isLoading ? (
        <WeatherSkeleton />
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
          {(isError || responseError) ? (
            <ErrorBlock onRetry={() => { void refetch() }} />
          ) : !current ? (
            // No data yet — show nothing (initial state before first fetch completes)
            null
          ) : (
            /* Populated: FitToBox scales the content to always fit the panel —
               no clipping, no scroll (shrinks even unreadably on tiny windows).
               The hourly strip (.wx-hourly) is the only element allowed to hide,
               via a container query at narrow widths. */
            <FitToBox>
              <div
                aria-label="Weather forecast"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--space-2)',
                  containerType: 'inline-size',
                }}
              >
                {/* ── Top row: left (time/location/temp) + right (stats) ── */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 'var(--space-2)',
                  }}
                >
                {/* LEFT: time, location, big temp, condition */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px',
                    minWidth: 0,
                  }}
                >
                  <span style={{ fontSize: 'var(--text-label)', color: 'var(--muted-foreground)' }}>
                    {timeLabel}
                  </span>
                  {location && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        color: 'var(--muted-foreground)',
                        minWidth: 0,
                      }}
                    >
                      <MapPin style={{ width: '0.7rem', height: '0.7rem', flexShrink: 0 }} aria-hidden="true" />
                      <span
                        style={{
                          fontSize: 'var(--text-label)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {location}
                      </span>
                    </div>
                  )}

                  {/* Big temperature (rem → scales with the fluid root font;
                      FitToBox shrinks further if the panel is short) */}
                  <span
                    style={{
                      fontSize: '2.75rem',
                      fontWeight: 700,
                      lineHeight: 1.05,
                      color: 'var(--foreground)',
                      letterSpacing: '-0.02em',
                    }}
                  >
                    {Math.round(current.temp)}°
                  </span>

                  {/* Condition icon + label */}
                  {(() => {
                    const { label, Icon: CondIcon } = getCondition(current.code)
                    return (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          color: 'var(--muted-foreground)',
                          minWidth: 0,
                        }}
                      >
                        <CondIcon style={{ width: '0.85rem', height: '0.85rem', flexShrink: 0 }} aria-hidden="true" />
                        <span
                          style={{
                            fontSize: 'var(--text-label)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {label}
                        </span>
                      </div>
                    )
                  })()}
                </div>

                {/* RIGHT: stats stack */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-end',
                    gap: '3px',
                    flexShrink: 0,
                    fontSize: 'var(--text-label)',
                    color: 'var(--muted-foreground)',
                    textAlign: 'right',
                  }}
                >
                  <span style={{ color: 'var(--foreground)', fontWeight: 500 }}>
                    Feels like {Math.round(current.feelsLike)}°
                  </span>
                  {daily && (
                    <span>H {Math.round(daily.tempMax)}° · L {Math.round(daily.tempMin)}°</span>
                  )}
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Droplets style={{ width: '0.8rem', height: '0.8rem', flexShrink: 0 }} aria-hidden="true" />
                    {Math.round(current.humidity)}%
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Wind style={{ width: '0.8rem', height: '0.8rem', flexShrink: 0 }} aria-hidden="true" />
                    {Math.round(current.wind)} mph
                  </span>
                  {daily && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Umbrella style={{ width: '0.8rem', height: '0.8rem', flexShrink: 0 }} aria-hidden="true" />
                      {daily.precipProb}%
                    </span>
                  )}
                </div>
              </div>

              {/* ── Bottom: hourly strip, full width, distributed to fit (no scroll).
                  Hidden at narrow panel widths via the .wx-hourly container query
                  (the one element allowed to disappear on small windows). ── */}
              {hourly.length > 0 && (
                <div
                  className="wx-hourly"
                  aria-label="Hourly forecast"
                  style={{
                    display: 'flex',
                    gap: '2px',
                    borderTop: '1px solid var(--border)',
                    paddingTop: 'var(--space-2)',
                    flexShrink: 0,
                  }}
                >
                  {hourly.map((entry) => {
                    const { Icon: HourIcon } = getCondition(entry.code)
                    return (
                      <div
                        key={entry.time}
                        style={{
                          flex: '1 1 0',
                          minWidth: 0,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: '2px',
                        }}
                      >
                        <span
                          style={{
                            fontSize: 'var(--text-label)',
                            color: 'var(--muted-foreground)',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {formatHour(entry.time)}
                        </span>
                        <HourIcon
                          style={{ width: '0.75rem', height: '0.75rem', color: 'var(--muted-foreground)', flexShrink: 0 }}
                          aria-hidden="true"
                        />
                        <span
                          style={{
                            fontSize: 'var(--text-label)',
                            color: 'var(--foreground)',
                            fontWeight: 500,
                          }}
                        >
                          {Math.round(entry.temp)}°
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
              </div>
            </FitToBox>
          )}
        </div>
      )}
    </PanelShell>
  )
}
