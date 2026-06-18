/**
 * server/providers/weather.ts — WeatherProvider: PanelProvider<WeatherData>
 *
 * Fetches current weather conditions for the user's location.
 * Location precedence (D-04):
 *   1. config.location.lat/lng when both are set (no ip-api call)
 *   2. ip-api.com HTTP geo-IP auto-detect (backend-only, T-05-01)
 *
 * Data source: open-meteo.com (no API key, 10K calls/day free)
 * Cache: 10-minute TTL via getOrFetch(600_000)
 *
 * Security:
 *   T-05-01: ip-api.com is HTTP-only free tier — called from backend only, never browser.
 *   T-05-02: Returns only numeric weather data, no secrets.
 *   T-05-04: Parses only status/lat/lon/timezone/city/regionName from ip-api response
 *            (SSRF guard — these values are display-only, never used as filesystem paths
 *            or in fetch URLs).
 */
import type { PanelProvider } from './types.js'
import { loadConfig } from '../config/loader.js'

// ─── WeatherData interface ────────────────────────────────────────────────────

export interface WeatherData {
  current: {
    temp: number
    code: number
    feelsLike: number
    humidity: number
    wind: number
  }
  daily: {
    tempMax: number
    tempMin: number
    code: number
    precipProb: number
  }
  hourly: Array<{
    time: string
    temp: number
    code: number
  }>
  /** Display-only location label (e.g. "San Clemente, CA") or null when using config lat/lng */
  location: string | null
}

// ─── Internal types for raw open-meteo response ───────────────────────────────

interface OpenMeteoResponse {
  current: {
    time: string
    temperature_2m: number
    weather_code: number
    apparent_temperature: number
    relative_humidity_2m: number
    wind_speed_10m: number
  }
  hourly: {
    time: string[]
    temperature_2m: number[]
    weather_code: number[]
  }
  daily: {
    time: string[]
    temperature_2m_max: number[]
    temperature_2m_min: number[]
    weather_code: number[]
    precipitation_probability_max: Array<number | null>
  }
}

// ─── Hourly strip extraction ──────────────────────────────────────────────────

/**
 * Extract up to 12 hourly entries starting at/after current.time (Pitfall 2).
 * open-meteo returns hourly data from midnight, so we must skip past-hours first.
 */
function extractHourlyStrip(
  hourly: OpenMeteoResponse['hourly'],
  currentTime: string,
  count = 12,
): WeatherData['hourly'] {
  const startIndex = hourly.time.findIndex((t) => t >= currentTime)
  if (startIndex === -1) return []
  return hourly.time.slice(startIndex, startIndex + count).map((time, i) => ({
    time,
    temp: hourly.temperature_2m[startIndex + i],
    code: hourly.weather_code[startIndex + i],
  }))
}

// ─── WeatherProvider ──────────────────────────────────────────────────────────

export class WeatherProvider implements PanelProvider<WeatherData> {
  readonly id = 'weather'
  lastFetchedAt: Date | null = null
  private cachedData: WeatherData | null = null

  async fetch(): Promise<WeatherData> {
    const config = loadConfig()

    // Location precedence: config overrides IP auto-detect (D-04)
    let lat: number, lon: number
    let location: string | null = null
    if (config.location?.lat != null && config.location?.lng != null) {
      lat = config.location.lat
      lon = config.location.lng
      // location label is null when using config coordinates (user already knows where they are)
    } else {
      // HTTP-only — MUST be called from backend only (ip-api.com free tier, T-05-01)
      // Request city + regionName for the location label; display-only, never used as a path (T-05-04)
      const geoRes = await fetch('http://ip-api.com/json?fields=status,lat,lon,timezone,city,regionName')
      if (!geoRes.ok) throw new Error('Geo-IP lookup failed')
      // Parse only the safe fields we need (T-05-04 SSRF guard)
      const geo = (await geoRes.json()) as {
        status: string
        lat: number
        lon: number
        timezone: string
        city?: string
        regionName?: string
      }
      if (geo.status !== 'success') throw new Error('Geo-IP lookup failed')
      // Use only numeric lat/lon — never use response values as filesystem paths or fetch URLs
      lat = geo.lat
      lon = geo.lon
      // Build display-only location label — never used in fetch URLs or filesystem paths (T-05-04)
      if (geo.city) {
        location = geo.regionName ? `${geo.city}, ${geo.regionName}` : geo.city
      }
    }

    // Build open-meteo URL via URL API (no concatenation) — HTTPS, no key required
    const url = new URL('https://api.open-meteo.com/v1/forecast')
    url.searchParams.set('latitude', String(lat))
    url.searchParams.set('longitude', String(lon))
    url.searchParams.set('current', 'temperature_2m,weather_code,apparent_temperature,relative_humidity_2m,wind_speed_10m')
    url.searchParams.set('daily', 'temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max')
    url.searchParams.set('hourly', 'temperature_2m,weather_code')
    url.searchParams.set('temperature_unit', 'fahrenheit') // D-02
    url.searchParams.set('wind_speed_unit', 'mph') // US user
    url.searchParams.set('timezone', 'auto')
    url.searchParams.set('forecast_days', '2') // today + buffer for 12h look-ahead

    const wxRes = await fetch(url.toString())
    if (!wxRes.ok) throw new Error(`open-meteo HTTP error: ${wxRes.status}`)
    const wx = (await wxRes.json()) as OpenMeteoResponse

    // Map to WeatherData
    const weatherData: WeatherData = {
      current: {
        temp: wx.current.temperature_2m,
        code: wx.current.weather_code,
        feelsLike: wx.current.apparent_temperature,
        humidity: wx.current.relative_humidity_2m,
        wind: wx.current.wind_speed_10m,
      },
      daily: {
        tempMax: wx.daily.temperature_2m_max[0],
        tempMin: wx.daily.temperature_2m_min[0],
        code: wx.daily.weather_code[0],
        precipProb: wx.daily.precipitation_probability_max[0] ?? 0,
      },
      hourly: extractHourlyStrip(wx.hourly, wx.current.time),
      location,
    }

    this.lastFetchedAt = new Date()
    this.cachedData = weatherData
    return weatherData
  }

  async getOrFetch(maxAgeMs: number): Promise<WeatherData> {
    const now = Date.now()
    if (
      this.cachedData &&
      this.lastFetchedAt &&
      now - this.lastFetchedAt.getTime() < maxAgeMs
    ) {
      return this.cachedData
    }
    return this.fetch()
  }
}

/** Singleton — do NOT re-instantiate per request; TTL cache lives on this instance */
export const weatherProvider = new WeatherProvider()
