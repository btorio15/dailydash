/**
 * server/providers/weather.test.ts — Tests for WX-01, WX-02 + extended fields.
 *
 * Covers:
 *   WX-01: WeatherProvider fetches from ip-api.com then open-meteo (no config override)
 *   WX-01: WeatherProvider uses config lat/lng when set (no ip-api call)
 *   WX-01+02: getOrFetch returns cached data within TTL (fetch called once)
 *   WX-01: Geo-IP failure throws (no hardcoded-city fallback, D-05)
 *   WX-02: hourly array ≤ 12 entries starting at/after current.time (Pitfall 2)
 *   NEW: feelsLike, humidity, wind in current; precipProb in daily; location label
 *   NEW: open-meteo URL includes new params
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// ─── Mock data ────────────────────────────────────────────────────────────────

/** Minimal ip-api.com success response — includes city/regionName for location label */
const GEO_RESPONSE = {
  status: 'success',
  lat: 37.42,
  lon: -122.06,
  timezone: 'America/Los_Angeles',
  city: 'Mountain View',
  regionName: 'California',
}

/** Minimal open-meteo success response with hourly data starting at midnight */
function makeOpenMeteoResponse(currentTime = '2026-06-17T10:00') {
  // Build 48 hourly slots (2 days): first 10 are before current hour, rest are after
  const times: string[] = []
  const temps: number[] = []
  const codes: number[] = []
  for (let day = 0; day < 2; day++) {
    for (let h = 0; h < 24; h++) {
      times.push(`2026-06-1${7 + day}T${String(h).padStart(2, '0')}:00`)
      temps.push(55 + h)
      codes.push(1)
    }
  }
  return {
    latitude: 37.42,
    longitude: -122.06,
    timezone: 'America/Los_Angeles',
    current: {
      time: currentTime,
      temperature_2m: 63.2,
      weather_code: 1,
      apparent_temperature: 61.0,
      relative_humidity_2m: 72,
      wind_speed_10m: 8.5,
    },
    hourly: {
      time: times,
      temperature_2m: temps,
      weather_code: codes,
    },
    daily: {
      time: ['2026-06-17', '2026-06-18'],
      temperature_2m_max: [72.4, 68.1],
      temperature_2m_min: [54.2, 52.8],
      weather_code: [1, 3],
      precipitation_probability_max: [20, 45],
    },
  }
}

/** Helper: build a minimal Response mock */
function mockResponse(body: unknown, ok = true) {
  return {
    ok,
    status: ok ? 200 : 500,
    json: async () => body,
  } as unknown as Response
}

// ─── Module mocking ───────────────────────────────────────────────────────────

vi.mock('../config/loader.js', () => ({
  loadConfig: vi.fn().mockReturnValue({ quickLinks: [], location: undefined }),
}))

// ─── Helpers ─────────────────────────────────────────────────────────────────

let tempDir: string

beforeEach(async () => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-weather-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempDir
  vi.resetModules()
  // Reset the loadConfig mock to no-location default before each test
  const { loadConfig } = await import('../config/loader.js')
  vi.mocked(loadConfig).mockReturnValue({ quickLinks: [], location: undefined } as unknown as ReturnType<typeof loadConfig>)
})

afterEach(() => {
  delete process.env.DAILYDASH_CONFIG_DIR
  rmSync(tempDir, { recursive: true, force: true })
  vi.restoreAllMocks()
})

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('WeatherProvider — ip-api → open-meteo flow (no config override)', () => {
  it('calls ip-api.com then open-meteo and returns WeatherData', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(mockResponse(GEO_RESPONSE))           // ip-api.com
      .mockResolvedValueOnce(mockResponse(makeOpenMeteoResponse())) // open-meteo

    const { weatherProvider } = await import('./weather.js')
    const data = await weatherProvider.fetch()

    // Both APIs called
    expect(fetchSpy).toHaveBeenCalledTimes(2)
    const [firstCall, secondCall] = fetchSpy.mock.calls
    expect(String(firstCall[0])).toContain('ip-api.com')
    expect(String(secondCall[0])).toContain('open-meteo.com')

    // WeatherData shape — existing fields
    expect(data.current.temp).toBeCloseTo(63.2, 1)
    expect(data.current.code).toBe(1)
    expect(data.daily.tempMax).toBeCloseTo(72.4, 1)
    expect(data.daily.tempMin).toBeCloseTo(54.2, 1)
    expect(Array.isArray(data.hourly)).toBe(true)
    // New fields: feelsLike, humidity, wind
    expect(data.current.feelsLike).toBeCloseTo(61.0, 1)
    expect(data.current.humidity).toBe(72)
    expect(data.current.wind).toBeCloseTo(8.5, 1)
    // New field: precipProb
    expect(data.daily.precipProb).toBe(20)
    // Location label from ip-api city + regionName
    expect(data.location).toBe('Mountain View, California')
  })
})

describe('WeatherProvider — config location override (D-04)', () => {
  it('does NOT call ip-api.com when config.location.lat/lng are set', async () => {
    const { loadConfig } = await import('../config/loader.js')
    vi.mocked(loadConfig).mockReturnValue({
      quickLinks: [],
      location: { lat: 40.71, lng: -74.01 },
    } as unknown as ReturnType<typeof loadConfig>)

    const fetchSpy = vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(mockResponse(makeOpenMeteoResponse())) // open-meteo only

    const { weatherProvider } = await import('./weather.js')
    await weatherProvider.fetch()

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(String(fetchSpy.mock.calls[0][0])).toContain('open-meteo.com')
    expect(String(fetchSpy.mock.calls[0][0])).not.toContain('ip-api.com')
  })

  it('sets location to null when config.location.lat/lng are set (no ip-api call)', async () => {
    const { loadConfig } = await import('../config/loader.js')
    vi.mocked(loadConfig).mockReturnValue({
      quickLinks: [],
      location: { lat: 40.71, lng: -74.01 },
    } as unknown as ReturnType<typeof loadConfig>)

    vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(mockResponse(makeOpenMeteoResponse()))

    const { weatherProvider } = await import('./weather.js')
    const data = await weatherProvider.fetch()

    expect(data.location).toBeNull()
  })
})

describe('WeatherProvider — getOrFetch TTL cache', () => {
  it('returns cached data on the second call within TTL (fetch called once)', async () => {
    vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(mockResponse(GEO_RESPONSE))
      .mockResolvedValueOnce(mockResponse(makeOpenMeteoResponse()))

    const { weatherProvider } = await import('./weather.js')
    const first = await weatherProvider.getOrFetch(600_000)
    const second = await weatherProvider.getOrFetch(600_000)

    // fetch was called exactly twice (ip-api + open-meteo) for ONE underlying fetch()
    expect(vi.mocked(global.fetch)).toHaveBeenCalledTimes(2)
    expect(first).toBe(second)
  })
})

describe('WeatherProvider — Geo-IP failure (D-05)', () => {
  it('throws "Geo-IP lookup failed" when ip-api returns status != success', async () => {
    vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(mockResponse({ status: 'fail' }))

    const { weatherProvider } = await import('./weather.js')
    await expect(weatherProvider.fetch()).rejects.toThrow('Geo-IP lookup failed')
  })

  it('throws "Geo-IP lookup failed" when ip-api HTTP response is not ok', async () => {
    vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(mockResponse({}, false))

    const { weatherProvider } = await import('./weather.js')
    await expect(weatherProvider.fetch()).rejects.toThrow('Geo-IP lookup failed')
  })
})

describe('WeatherProvider — open-meteo URL params', () => {
  it('includes new current params (apparent_temperature, relative_humidity_2m, wind_speed_10m) in URL', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(mockResponse(GEO_RESPONSE))
      .mockResolvedValueOnce(mockResponse(makeOpenMeteoResponse()))

    const { weatherProvider } = await import('./weather.js')
    await weatherProvider.fetch()

    const openMeteoUrl = String(fetchSpy.mock.calls[1][0])
    expect(openMeteoUrl).toContain('apparent_temperature')
    expect(openMeteoUrl).toContain('relative_humidity_2m')
    expect(openMeteoUrl).toContain('wind_speed_10m')
  })

  it('includes precipitation_probability_max in daily param', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(mockResponse(GEO_RESPONSE))
      .mockResolvedValueOnce(mockResponse(makeOpenMeteoResponse()))

    const { weatherProvider } = await import('./weather.js')
    await weatherProvider.fetch()

    const openMeteoUrl = String(fetchSpy.mock.calls[1][0])
    expect(openMeteoUrl).toContain('precipitation_probability_max')
  })

  it('includes wind_speed_unit=mph in URL', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(mockResponse(GEO_RESPONSE))
      .mockResolvedValueOnce(mockResponse(makeOpenMeteoResponse()))

    const { weatherProvider } = await import('./weather.js')
    await weatherProvider.fetch()

    const openMeteoUrl = String(fetchSpy.mock.calls[1][0])
    expect(openMeteoUrl).toContain('wind_speed_unit=mph')
  })
})

describe('WeatherProvider — ip-api URL includes city/regionName fields', () => {
  it('requests city and regionName from ip-api', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(mockResponse(GEO_RESPONSE))
      .mockResolvedValueOnce(mockResponse(makeOpenMeteoResponse()))

    const { weatherProvider } = await import('./weather.js')
    await weatherProvider.fetch()

    const ipApiUrl = String(fetchSpy.mock.calls[0][0])
    expect(ipApiUrl).toContain('city')
    expect(ipApiUrl).toContain('regionName')
  })
})

describe('WeatherProvider — null precipProb coercion', () => {
  it('coerces null precipitation_probability_max to 0', async () => {
    const wxWithNullPrecip = {
      ...makeOpenMeteoResponse(),
      daily: {
        time: ['2026-06-17', '2026-06-18'],
        temperature_2m_max: [72.4, 68.1],
        temperature_2m_min: [54.2, 52.8],
        weather_code: [1, 3],
        precipitation_probability_max: [null, 45],
      },
    }

    vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(mockResponse(GEO_RESPONSE))
      .mockResolvedValueOnce(mockResponse(wxWithNullPrecip))

    const { weatherProvider } = await import('./weather.js')
    const data = await weatherProvider.fetch()

    expect(data.daily.precipProb).toBe(0)
  })
})

describe('WeatherProvider — hourly strip extraction (Pitfall 2)', () => {
  it('hourly array contains at most 12 entries and starts at/after current.time', async () => {
    vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(mockResponse(GEO_RESPONSE))
      .mockResolvedValueOnce(mockResponse(makeOpenMeteoResponse('2026-06-17T10:00')))

    const { weatherProvider } = await import('./weather.js')
    const data = await weatherProvider.fetch()

    expect(data.hourly.length).toBeLessThanOrEqual(12)
    // Every entry time must be >= '2026-06-17T10:00'
    for (const entry of data.hourly) {
      expect(entry.time >= '2026-06-17T10:00').toBe(true)
    }
  })
})
