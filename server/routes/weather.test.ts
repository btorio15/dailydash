/**
 * server/routes/weather.test.ts — RED stubs for WX-01/WX-02 HTTP layer.
 *
 * Tests will FAIL until weather.ts route is created and registered in app.ts.
 *
 * Covers:
 *   - GET /api/weather returns PanelResponse envelope on success
 *   - GET /api/weather returns error in envelope on provider throw (not HTTP error)
 *   - Response JSON contains no secret/token/apiKey keys (T-05-02 leakage guard)
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { PanelResponse } from '../providers/types.js'
import type { WeatherData } from '../providers/weather.js'

type WeatherBody = PanelResponse<WeatherData>

/** Minimal WeatherData for success responses */
const MOCK_WEATHER_DATA: WeatherData = {
  current: { temp: 63.2, code: 1, feelsLike: 61.0, humidity: 72, wind: 8.5 },
  daily: { tempMax: 72.4, tempMin: 54.2, code: 1, precipProb: 20 },
  hourly: [
    { time: '2026-06-17T10:00', temp: 63.0, code: 1 },
    { time: '2026-06-17T11:00', temp: 65.0, code: 1 },
  ],
  location: 'Mountain View, California',
}

let tempDir: string

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-weather-route-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempDir
  vi.resetModules()
})

afterEach(() => {
  vi.restoreAllMocks()
  delete process.env.DAILYDASH_CONFIG_DIR
  rmSync(tempDir, { recursive: true, force: true })
  vi.resetModules()
})

// ─── Envelope shape ───────────────────────────────────────────────────────────

describe('GET /api/weather — PanelResponse envelope', () => {
  it('returns { data, lastFetchedAt, error } on success', async () => {
    // Spy on weatherProvider.getOrFetch to return mock data
    vi.doMock('../providers/weather.js', () => ({
      weatherProvider: {
        getOrFetch: vi.fn().mockResolvedValue(MOCK_WEATHER_DATA),
        lastFetchedAt: new Date('2026-06-17T10:00:00.000Z'),
      },
    }))

    const { weatherRoute } = await import('./weather.js')
    const res = await weatherRoute.fetch(
      new Request('http://localhost/weather'),
    )
    const body = await res.json() as WeatherBody

    expect(body).toHaveProperty('data')
    expect(body).toHaveProperty('lastFetchedAt')
    expect(body).toHaveProperty('error')
    expect(Object.keys(body)).toHaveLength(3)
    expect(body.data).toEqual(MOCK_WEATHER_DATA)
    expect(body.error).toBeNull()
    expect(body.lastFetchedAt).toBeTruthy()
  })

  it('returns { data: null, error: <message> } when provider throws', async () => {
    vi.doMock('../providers/weather.js', () => ({
      weatherProvider: {
        getOrFetch: vi.fn().mockRejectedValue(new Error('Geo-IP lookup failed')),
        lastFetchedAt: null,
      },
    }))

    const { weatherRoute } = await import('./weather.js')
    const res = await weatherRoute.fetch(
      new Request('http://localhost/weather'),
    )
    const body = await res.json() as WeatherBody

    expect(body.data).toBeNull()
    expect(body.lastFetchedAt).toBeNull()
    expect(body.error).toBe('Geo-IP lookup failed')
    // HTTP status is 200 (error in envelope, not HTTP error — matches calendar route)
    expect(res.status).toBe(200)
  })
})

// ─── Secret leakage guard (T-05-02) ─────────────────────────────────────────

describe('GET /api/weather — secret leakage guard (T-05-02)', () => {
  it('response body contains no apiKey, token, or secret keys', async () => {
    vi.doMock('../providers/weather.js', () => ({
      weatherProvider: {
        getOrFetch: vi.fn().mockResolvedValue(MOCK_WEATHER_DATA),
        lastFetchedAt: new Date('2026-06-17T10:00:00.000Z'),
      },
    }))

    const { weatherRoute } = await import('./weather.js')
    const res = await weatherRoute.fetch(
      new Request('http://localhost/weather'),
    )
    const body = await res.json() as Record<string, unknown>

    // Flatten all keys in response body (including nested)
    const flattenKeys = (obj: unknown, prefix = ''): string[] => {
      if (typeof obj !== 'object' || obj === null) return []
      return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) => [
        prefix ? `${prefix}.${k}` : k,
        ...flattenKeys(v, prefix ? `${prefix}.${k}` : k),
      ])
    }

    const allKeys = flattenKeys(body)
    const forbidden = ['apiKey', 'token', 'secret', 'apikey', 'api_key']
    for (const key of allKeys) {
      const lastSegment = key.split('.').pop()!.toLowerCase()
      expect(forbidden.some(f => lastSegment.includes(f))).toBe(false)
    }
  })
})
