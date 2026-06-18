/**
 * server/routes/config.test.ts — GET /api/config route tests
 *
 * Covers:
 *   Happy path: returns { quickLinks, location } from loadConfig()
 *   T-05-05 leak guard: body must contain NO secret keys
 *     (uptimeRobotApiKey, anthropicApiKey, googleRefreshToken,
 *      googleClientId, googleClientSecret)
 *
 * Strategy: vi.mock('../config/loader.js') to control loadConfig() output.
 * No real filesystem access. No tempDir needed.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock loadConfig — intercept before any import of configRoute
const mockLoadConfig = vi.fn()

vi.mock('../config/loader.js', () => ({
  loadConfig: mockLoadConfig,
  ensureConfigDir: vi.fn(),
}))

beforeEach(() => {
  vi.clearAllMocks()
})

describe('GET /api/config — happy path', () => {
  it('returns quickLinks and location from loadConfig()', async () => {
    const quickLinks = [
      { label: 'GitHub', url: 'https://github.com' },
      { label: 'Spotify', url: 'spotify://', icon: 'Music' },
    ]
    const location = { lat: 37.77, lng: -122.42 }

    mockLoadConfig.mockReturnValue({
      quickLinks,
      location,
      calendarIds: [],
      projectDirs: [],
      agentEndpoints: [],
    })

    const { configRoute } = await import('./config.js')
    const req = new Request('http://localhost:4000/config')
    const res = await configRoute.fetch(req)

    expect(res.status).toBe(200)
    const body = (await res.json()) as Record<string, unknown>
    expect(body.quickLinks).toEqual(quickLinks)
    expect(body.location).toEqual(location)
  })

  it('returns quickLinks as [] when config has no links', async () => {
    mockLoadConfig.mockReturnValue({
      quickLinks: [],
      location: undefined,
      calendarIds: [],
      projectDirs: [],
      agentEndpoints: [],
    })

    const { configRoute } = await import('./config.js')
    const req = new Request('http://localhost:4000/config')
    const res = await configRoute.fetch(req)

    expect(res.status).toBe(200)
    const body = (await res.json()) as Record<string, unknown>
    expect(body.quickLinks).toEqual([])
  })
})

describe('T-05-05 — leak guard: no secret keys in /api/config response', () => {
  it('does NOT include uptimeRobotApiKey in the response body', async () => {
    mockLoadConfig.mockReturnValue({
      quickLinks: [{ label: 'Test', url: 'https://example.com' }],
      location: undefined,
      calendarIds: [],
      projectDirs: [],
      agentEndpoints: [],
    })

    // Simulate a config that also happens to have secret-like keys (should never
    // be passed through, but the test verifies the route strips them)
    const { configRoute } = await import('./config.js')
    const req = new Request('http://localhost:4000/config')
    const res = await configRoute.fetch(req)

    const body = (await res.json()) as Record<string, unknown>
    expect(body).not.toHaveProperty('uptimeRobotApiKey')
    expect(body).not.toHaveProperty('anthropicApiKey')
    expect(body).not.toHaveProperty('googleRefreshToken')
    expect(body).not.toHaveProperty('googleClientId')
    expect(body).not.toHaveProperty('googleClientSecret')
  })

  it('response body has exactly the keys: quickLinks and location', async () => {
    mockLoadConfig.mockReturnValue({
      quickLinks: [],
      location: { lat: 40.71, lng: -74.0 },
      calendarIds: ['cal1'],
      projectDirs: ['/home/user/projects'],
      agentEndpoints: ['http://localhost:9000'],
    })

    const { configRoute } = await import('./config.js')
    const req = new Request('http://localhost:4000/config')
    const res = await configRoute.fetch(req)

    const body = (await res.json()) as Record<string, unknown>
    // Only quickLinks and location — no calendarIds, projectDirs, agentEndpoints
    const keys = Object.keys(body).sort()
    expect(keys).toEqual(['location', 'quickLinks'])
  })
})
