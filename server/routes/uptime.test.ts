import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { PanelResponse } from '../providers/types.js'
import type { UptimeData } from '../providers/uptime.js'

/**
 * Uptime route tests — UP-03 HTTP layer integration.
 *
 * Uses the same temp-dir + env-override harness from load.test.ts:
 *   - mkdtempSync + DAILYDASH_CONFIG_DIR for isolated config
 *   - vi.resetModules() in beforeEach/afterEach for clean module state
 *   - vi.stubGlobal('fetch', ...) to mock UptimeRobot API calls
 *   - Dynamic import (await import('../app.js')) AFTER env is set
 *
 * Tests MUST fail initially (route not yet registered in app.ts).
 */

const TEST_API_KEY = 'ur-test-key-abc123'

type UptimeBody = PanelResponse<UptimeData>

/** Minimal UptimeRobot response payload for success cases */
function makeUptimeRobotResponse(monitors: unknown[] = []) {
  return {
    stat: 'ok',
    pagination: { offset: 0, limit: 50, total: monitors.length },
    monitors,
  }
}

let tempDir: string

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-uptime-route-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempDir
  // Clear module cache so CONFIG_PATH and uptimeProvider re-resolve on each test
  vi.resetModules()
})

afterEach(() => {
  vi.unstubAllGlobals()
  delete process.env.DAILYDASH_CONFIG_DIR
  rmSync(tempDir, { recursive: true, force: true })
  vi.resetModules()
})

// ─── Envelope shape ───────────────────────────────────────────────────────────

describe('GET /api/uptime — PanelResponse envelope', () => {
  it('returns a body with exactly data, lastFetchedAt, error keys', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse([
        { id: 1, friendly_name: 'Site', url: 'https://site.com', status: 2, logs: [] },
      ]),
    })
    vi.stubGlobal('fetch', mockFetch)

    const { app } = await import('../app.js')
    const res = await app.fetch(
      new Request('http://localhost/api/uptime?lastOpenedAt=2026-01-01T08:00:00.000Z'),
    )

    const body = await res.json() as UptimeBody
    expect(body).toHaveProperty('data')
    expect(body).toHaveProperty('lastFetchedAt')
    expect(body).toHaveProperty('error')
    // Exact top-level key count: no extra fields
    expect(Object.keys(body)).toHaveLength(3)
  })

  it('data.lastOpenedAt echoes the lastOpenedAt query param', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse([]),
    }))

    const lastOpenedAt = '2026-06-01T08:30:00.000Z'
    const { app } = await import('../app.js')
    const res = await app.fetch(
      new Request(`http://localhost/api/uptime?lastOpenedAt=${lastOpenedAt}`),
    )

    const body = await res.json() as UptimeBody
    expect(body.data).not.toBeNull()
    expect(body.data?.lastOpenedAt).toBe(lastOpenedAt)
    expect(body.error).toBeNull()
  })
})

// ─── lastOpenedAt validation ──────────────────────────────────────────────────

describe('GET /api/uptime — lastOpenedAt validation', () => {
  it('invalid lastOpenedAt query value results in data.lastOpenedAt === null (fallback, no crash)', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse([]),
    }))

    const { app } = await import('../app.js')
    const res = await app.fetch(
      new Request('http://localhost/api/uptime?lastOpenedAt=not-a-date'),
    )

    expect(res.status).toBe(200)
    const body = await res.json() as UptimeBody
    expect(body.data).not.toBeNull()
    expect(body.data?.lastOpenedAt).toBeNull()
    expect(body.error).toBeNull()
  })

  it('missing lastOpenedAt param results in data.lastOpenedAt === null', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse([]),
    }))

    const { app } = await import('../app.js')
    const res = await app.fetch(new Request('http://localhost/api/uptime'))

    expect(res.status).toBe(200)
    const body = await res.json() as UptimeBody
    expect(body.data).not.toBeNull()
    expect(body.data?.lastOpenedAt).toBeNull()
    expect(body.error).toBeNull()
  })
})

// ─── Config state (no API key) ────────────────────────────────────────────────

describe('GET /api/uptime — config state (no uptimeRobotApiKey)', () => {
  it('with NO uptimeRobotApiKey, returns configured:false and monitors.length === 0 (CR-02, D-10)', async () => {
    // Write secrets.json WITHOUT uptimeRobotApiKey
    writeFileSync(join(tempDir, 'secrets.json'), JSON.stringify({}))

    // fetch should NOT be called
    const mockFetch = vi.fn()
    vi.stubGlobal('fetch', mockFetch)

    const { app } = await import('../app.js')
    const res = await app.fetch(
      new Request('http://localhost/api/uptime?lastOpenedAt=2026-01-01T08:00:00.000Z'),
    )

    expect(res.status).toBe(200)
    const body = await res.json() as UptimeBody
    expect(body.error).toBeNull()
    expect(body.data).not.toBeNull()
    expect(body.data?.monitors).toHaveLength(0)
    // CR-02: no-key sentinel must carry configured:false so client can show ConfigBlock
    // (not EmptyBlock which renders for a valid key with zero monitors)
    expect(body.data?.configured).toBe(false)
    // UptimeRobot API must NOT have been called
    expect(mockFetch).not.toHaveBeenCalled()
  })
})

// ─── Error surfacing (no key leakage) ────────────────────────────────────────

describe('GET /api/uptime — provider error surfacing + secret leakage guard', () => {
  it('fetch rejection yields error as non-empty string and data null', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network failure')))

    const { app } = await import('../app.js')
    const res = await app.fetch(new Request('http://localhost/api/uptime'))

    expect(res.status).toBe(200)
    const body = await res.json() as UptimeBody
    expect(body.data).toBeNull()
    expect(typeof body.error).toBe('string')
    expect((body.error ?? '').length).toBeGreaterThan(0)
  })

  it('non-ok HTTP response yields error as non-empty string and data null', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
    }))

    const { app } = await import('../app.js')
    const res = await app.fetch(new Request('http://localhost/api/uptime'))

    expect(res.status).toBe(200)
    const body = await res.json() as UptimeBody
    expect(body.data).toBeNull()
    expect(typeof body.error).toBe('string')
    expect((body.error ?? '').length).toBeGreaterThan(0)
  })

  it('secret leakage guard: api key must not appear in error response body', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Connection refused')))

    const { app } = await import('../app.js')
    const res = await app.fetch(new Request('http://localhost/api/uptime'))

    const body = await res.json() as UptimeBody
    expect(JSON.stringify(body)).not.toContain(TEST_API_KEY)
  })

  it('secret leakage guard: api key must not appear in success response body', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse([
        { id: 1, friendly_name: 'Site', url: 'https://site.com', status: 2, logs: [] },
      ]),
    }))

    const { app } = await import('../app.js')
    const res = await app.fetch(
      new Request('http://localhost/api/uptime?lastOpenedAt=2026-01-01T08:00:00.000Z'),
    )

    const body = await res.json() as UptimeBody
    expect(JSON.stringify(body)).not.toContain(TEST_API_KEY)
  })
})
