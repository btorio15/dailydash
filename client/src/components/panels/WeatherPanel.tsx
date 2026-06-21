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
  MapPin,
  Sun,
  type LucideIcon,
} from 'lucide-react'
import { useState, useEffect } from 'react'
import { useWeather } from '@/lib/api'
import { PanelShell } from './PanelShell'
import { WeatherSkeleton } from './PanelSkeletons'
import { Button } from '@/components/ui/button'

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

// ─── Upcoming rain outlook (next ~12h hourly codes) ──────────────────────────

type RainCat = 'storm' | 'rain' | 'snow' | 'light'

// WMO code → precip category (per open-meteo table). Non-precip codes → null.
const PRECIP_LIGHT = new Set([51, 53, 55, 56, 57, 61, 80]) // drizzle, light rain, light showers
const PRECIP_RAIN = new Set([63, 65, 66, 67, 81])          // rain, heavy/freezing rain, showers
const PRECIP_STORM = new Set([82, 95, 96, 99])             // violent showers, thunderstorm
const PRECIP_SNOW = new Set([71, 73, 75, 77, 85, 86])      // snow / snow showers

function categorizePrecip(code: number): RainCat | null {
  if (PRECIP_STORM.has(code)) return 'storm'
  if (PRECIP_RAIN.has(code)) return 'rain'
  if (PRECIP_SNOW.has(code)) return 'snow'
  if (PRECIP_LIGHT.has(code)) return 'light'
  return null
}

const CAT_RANK: Record<RainCat, number> = { light: 1, snow: 2, rain: 2, storm: 3 }
const CAT_LABEL: Record<RainCat, string> = {
  storm: 'Storms',
  rain: 'Rain',
  snow: 'Snow',
  light: 'Light showers',
}
const CAT_ICON: Record<RainCat, LucideIcon> = {
  storm: CloudLightning,
  rain: CloudRain,
  snow: CloudSnow,
  light: CloudDrizzle,
}
const CAT_COLOR: Record<RainCat, string> = {
  storm: 'var(--status-down)',
  rain: 'var(--primary)',
  snow: 'var(--primary)',
  light: 'var(--primary)',
}

interface Outlook {
  headline: string
  detail: string
  Icon: LucideIcon
  color: string
}

/**
 * Summarize precipitation across the upcoming hourly entries (~12h):
 *   - none → "Clear weather"
 *   - some → category (Light showers / Rain / Storms / Snow) by worst severity in
 *     the first precip block, with start/end times. If it's precipitating now
 *     (index 0), phrase as "Until {end}".
 */
function describeUpcoming(hourly: Array<{ time: string; temp: number; code: number }>): Outlook {
  const start = hourly.findIndex((h) => categorizePrecip(h.code) !== null)
  if (start === -1) {
    return {
      headline: 'Clear weather',
      detail: 'No rain in the next 12 hours',
      Icon: Sun,
      color: 'var(--status-up)',
    }
  }
  let worst = categorizePrecip(hourly[start].code) as RainCat
  let end = start
  while (end < hourly.length && categorizePrecip(hourly[end].code) !== null) {
    const c = categorizePrecip(hourly[end].code) as RainCat
    if (CAT_RANK[c] > CAT_RANK[worst]) worst = c
    end++
  }
  const startTime = formatHour(hourly[start].time)
  const endTime = end < hourly.length ? formatHour(hourly[end].time) : null
  let detail: string
  if (start === 0) {
    detail = endTime ? `Until ${endTime}` : 'Continuing past the next 12 hours'
  } else {
    detail = endTime ? `Starting ${startTime} · ending ${endTime}` : `Starting ${startTime}`
  }
  return { headline: CAT_LABEL[worst], detail, Icon: CAT_ICON[worst], color: CAT_COLOR[worst] }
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
  const h24 = now.getHours()
  const meridiem = h24 < 12 ? 'AM' : 'PM'
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12
  const timeMain = `${hour12}:${String(now.getMinutes()).padStart(2, '0')}`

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
            /* Populated: daily-info panel as 3 divisions — time+location pinned
               top-left, temp details pinned top-right, rain blurb pinned to the
               bottom. justify-content: space-between fills the middle. Full-height
               flex (no transform) so width always fills — no right-side gap. */
            <div
              aria-label="Weather forecast"
              style={{
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
                gap: 'var(--space-3)',
              }}
            >
                {/* ── Top row: left (big clock + location) + right (temp + H/L) ── */}
                <div
                  style={{
                    // Grow to fill the band between the header and the rain blurb.
                    // containerType:size makes the cqh units on the clock/temp below
                    // resolve to THIS region's height, so the big values always fit
                    // it — tall panel or short — instead of capping out and leaving
                    // dead space.
                    flex: '1 1 0',
                    minHeight: 0,
                    containerType: 'size',
                    display: 'flex',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 'var(--space-3)',
                  }}
                >
                  {/* LEFT: big clock + location */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                    <span
                      style={{
                        fontSize: 'clamp(1.5rem, min(20cqw, 60cqh), 12rem)',
                        fontWeight: 700,
                        lineHeight: 1,
                        letterSpacing: '-0.02em',
                        color: 'var(--foreground)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {timeMain}
                      <span
                        style={{
                          fontSize: '0.42em',
                          fontWeight: 600,
                          marginLeft: '0.18em',
                          letterSpacing: 0,
                          color: 'var(--muted-foreground)',
                        }}
                      >
                        {meridiem}
                      </span>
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
                        <MapPin style={{ width: '0.8rem', height: '0.8rem', flexShrink: 0 }} aria-hidden="true" />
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
                  </div>

                  {/* RIGHT: current temp + condition + high/low */}
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-end',
                      gap: '2px',
                      flexShrink: 0,
                      textAlign: 'right',
                    }}
                  >
                    <span style={{ fontSize: 'clamp(1.4rem, min(18cqw, 52cqh), 11rem)', fontWeight: 700, lineHeight: 1, color: 'var(--foreground)' }}>
                      {Math.round(current.temp)}°
                    </span>
                    {(() => {
                      const { label, Icon: CondIcon } = getCondition(current.code)
                      return (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--muted-foreground)' }}>
                          <CondIcon style={{ width: '0.85rem', height: '0.85rem', flexShrink: 0 }} aria-hidden="true" />
                          <span style={{ fontSize: 'var(--text-label)', whiteSpace: 'nowrap' }}>{label}</span>
                        </div>
                      )
                    })()}
                    {daily && (
                      <span style={{ fontSize: 'var(--text-label)', color: 'var(--muted-foreground)', whiteSpace: 'nowrap' }}>
                        H {Math.round(daily.tempMax)}° · L {Math.round(daily.tempMin)}°
                      </span>
                    )}
                  </div>
                </div>

                {/* ── Rain outlook blurb (fills the space) ── */}
                {(() => {
                  const { headline, detail, Icon: OutIcon, color } = describeUpcoming(hourly)
                  return (
                    <div
                      aria-label="Rain outlook"
                      style={{
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 'var(--space-2)',
                        padding: 'var(--space-3)',
                        borderRadius: 'var(--radius)',
                        // Mix with transparent (not var(--card)) — card has hue 0, and
                        // oklch hue-interpolation would drag a green tint toward pink.
                        background: `color-mix(in oklch, ${color} 14%, transparent)`,
                        border: `1px solid color-mix(in oklch, ${color} 28%, transparent)`,
                      }}
                    >
                      <OutIcon style={{ width: '1.4rem', height: '1.4rem', color, flexShrink: 0 }} aria-hidden="true" />
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', minWidth: 0 }}>
                        <span style={{ fontSize: 'var(--text-body)', fontWeight: 600, color: 'var(--foreground)' }}>
                          {headline}
                        </span>
                        <span style={{ fontSize: 'var(--text-label)', color: 'var(--muted-foreground)' }}>
                          {detail}
                        </span>
                      </div>
                    </div>
                  )
                })()}
            </div>
          )}
        </div>
      )}
    </PanelShell>
  )
}
