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
import { useWeather } from '@/lib/api'
import { PanelShell } from './PanelShell'
import { WeatherSkeleton } from './PanelSkeletons'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'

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
            /* Populated: flex column filling full panel height, space-between so no dead space */
            <div
              aria-label="Weather forecast"
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                height: '100%',
                gap: 'var(--space-3)',
              }}
            >
              {/* ── Top: location + current conditions ── */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 'var(--space-1)',
                  paddingTop: 'var(--space-2)',
                }}
              >
                {/* Location label — omit when null (config lat/lng path) */}
                {location && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      color: 'var(--muted-foreground)',
                    }}
                  >
                    <MapPin
                      style={{ width: '11px', height: '11px', flexShrink: 0 }}
                      aria-hidden="true"
                    />
                    <span style={{ fontSize: 'var(--text-label)' }}>{location}</span>
                  </div>
                )}

                {/* Big temperature */}
                <span
                  style={{
                    fontSize: '3rem',
                    fontWeight: 700,
                    lineHeight: 1,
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
                        gap: 'var(--space-1)',
                        color: 'var(--muted-foreground)',
                      }}
                    >
                      <CondIcon
                        style={{ width: '14px', height: '14px', flexShrink: 0 }}
                        aria-hidden="true"
                      />
                      <span style={{ fontSize: 'var(--text-label)' }}>{label}</span>
                    </div>
                  )
                })()}

                {/* Feels like + Today high/low (WX-02) */}
                <span
                  style={{
                    fontSize: 'var(--text-label)',
                    color: 'var(--muted-foreground)',
                  }}
                >
                  Feels like {Math.round(current.feelsLike)}°
                </span>
                {daily && (
                  <span
                    style={{
                      fontSize: 'var(--text-label)',
                      color: 'var(--muted-foreground)',
                    }}
                  >
                    H {Math.round(daily.tempMax)}° · L {Math.round(daily.tempMin)}°
                  </span>
                )}
              </div>

              {/* ── Middle: detail chips row ── */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: 'var(--space-3)',
                  flexWrap: 'wrap',
                }}
              >
                {/* Humidity */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    color: 'var(--muted-foreground)',
                  }}
                >
                  <Droplets
                    style={{ width: '12px', height: '12px', flexShrink: 0 }}
                    aria-hidden="true"
                  />
                  <span style={{ fontSize: 'var(--text-label)' }}>{Math.round(current.humidity)}%</span>
                </div>

                {/* Wind */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    color: 'var(--muted-foreground)',
                  }}
                >
                  <Wind
                    style={{ width: '12px', height: '12px', flexShrink: 0 }}
                    aria-hidden="true"
                  />
                  <span style={{ fontSize: 'var(--text-label)' }}>{Math.round(current.wind)} mph</span>
                </div>

                {/* Precipitation probability */}
                {daily && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      color: 'var(--muted-foreground)',
                    }}
                  >
                    <Umbrella
                      style={{ width: '12px', height: '12px', flexShrink: 0 }}
                      aria-hidden="true"
                    />
                    <span style={{ fontSize: 'var(--text-label)' }}>{daily.precipProb}%</span>
                  </div>
                )}
              </div>

              {/* ── Bottom: ~12h hourly strip ── */}
              {hourly.length > 0 && (
                <ScrollArea orientation="horizontal" aria-label="Hourly forecast">
                  <div
                    style={{
                      display: 'flex',
                      gap: 'var(--space-2)',
                      paddingBottom: 'var(--space-1)',
                      borderTop: '1px solid var(--border)',
                      paddingTop: 'var(--space-2)',
                    }}
                  >
                    {hourly.map((entry) => {
                      const { Icon: HourIcon } = getCondition(entry.code)
                      return (
                        <div
                          key={entry.time}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '2px',
                            flexShrink: 0,
                            minWidth: '36px',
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
                            style={{ width: '12px', height: '12px', color: 'var(--muted-foreground)', flexShrink: 0 }}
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
                </ScrollArea>
              )}
            </div>
          )}
        </div>
      )}
    </PanelShell>
  )
}
