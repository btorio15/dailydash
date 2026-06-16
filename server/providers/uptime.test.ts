import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * UptimeProvider tests — unit tests for UP-01, UP-02, UP-03.
 *
 * Uses the temp-dir + env-override harness from loader.test.ts:
 *   - mkdtempSync + DAILYDASH_CONFIG_DIR for isolated config
 *   - vi.resetModules() in beforeEach/afterEach for clean module state
 *   - vi.stubGlobal('fetch', ...) to mock UptimeRobot API calls
 *   - vi.useFakeTimers() for deterministic 'now' in ongoing-elapsed / cache-TTL assertions
 *   - Dynamic import (await import('./uptime.js')) AFTER env is set
 */

const TEST_API_KEY = 'ur-test-key-abc123'

/** A minimal UptimeRobot response payload */
function makeUptimeRobotResponse(monitors: unknown[]) {
  return {
    stat: 'ok',
    pagination: { offset: 0, limit: 50, total: monitors.length },
    monitors,
  }
}

let tempDir: string

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-uptime-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempDir
  vi.resetModules()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  delete process.env.DAILYDASH_CONFIG_DIR
  rmSync(tempDir, { recursive: true, force: true })
  vi.resetModules()
})

// ─── UP-01: Status mapping ────────────────────────────────────────────────────

describe('UP-01 — status mapping', () => {
  it('maps status codes [0,1,2,8,9] to [paused,unknown,up,down,down]', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    const monitors = [
      { id: 1, friendly_name: 'A', url: 'https://a.com', status: 0, logs: [] },
      { id: 2, friendly_name: 'B', url: 'https://b.com', status: 1, logs: [] },
      { id: 3, friendly_name: 'C', url: 'https://c.com', status: 2, logs: [] },
      { id: 4, friendly_name: 'D', url: 'https://d.com', status: 8, logs: [] },
      { id: 5, friendly_name: 'E', url: 'https://e.com', status: 9, logs: [] },
    ]

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse(monitors),
    })
    vi.stubGlobal('fetch', mockFetch)

    const { uptimeProvider } = await import('./uptime.js')
    // Set a lastOpenedAt far in the past so no digest entries are generated
    const lastOpenedAt = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const data = await uptimeProvider.fetch(lastOpenedAt)

    const statuses = data.monitors.map((m) => m.status)
    // After sort: D(down), E(down), A(paused), B(unknown), C(up)
    // Let's check status values individually
    const monitorByName = Object.fromEntries(data.monitors.map((m) => [m.friendly_name, m]))
    expect(monitorByName['A'].status).toBe('paused')
    expect(monitorByName['B'].status).toBe('unknown')
    expect(monitorByName['C'].status).toBe('up')
    expect(monitorByName['D'].status).toBe('down')
    expect(monitorByName['E'].status).toBe('down')
  })

  it('maps status 8 ("seems down") to "down" — not unknown', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    const monitors = [
      { id: 1, friendly_name: 'SeemsDown', url: 'https://x.com', status: 8, logs: [] },
    ]

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse(monitors),
    }))

    const { uptimeProvider } = await import('./uptime.js')
    const data = await uptimeProvider.fetch(null)
    expect(data.monitors[0].status).toBe('down')
  })
})

// ─── UP-01: Monitor sort order ────────────────────────────────────────────────

describe('UP-01 — monitor sort order', () => {
  it('sorts monitors: down → paused → up; within group preserves API order', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    // Mixed order: up, down, paused, down, up — API order is preserved within each group
    const monitors = [
      { id: 1, friendly_name: 'Up1', url: 'https://u1.com', status: 2, logs: [] },
      { id: 2, friendly_name: 'Down1', url: 'https://d1.com', status: 9, logs: [] },
      { id: 3, friendly_name: 'Paused1', url: 'https://p1.com', status: 0, logs: [] },
      { id: 4, friendly_name: 'Down2', url: 'https://d2.com', status: 8, logs: [] },
      { id: 5, friendly_name: 'Up2', url: 'https://u2.com', status: 2, logs: [] },
    ]

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse(monitors),
    }))

    const { uptimeProvider } = await import('./uptime.js')
    const data = await uptimeProvider.fetch(null)

    const names = data.monitors.map((m) => m.friendly_name)
    // Expected: Down1, Down2 (API order within group), Paused1, Up1, Up2
    expect(names).toEqual(['Down1', 'Down2', 'Paused1', 'Up1', 'Up2'])
  })
})

// ─── UP-02: Digest — recovered outage ─────────────────────────────────────────

describe('UP-02 — digest: recovered outage', () => {
  it('type=1 log after lastOpenedAt with duration=1320s yields a "recovered" entry', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    // Set 'now' to a deterministic time: 2026-01-01T10:00:00Z
    const nowUnix = 1751364000 // 2026-01-01T10:00:00Z (approx)
    vi.setSystemTime(new Date(nowUnix * 1000))

    const lastOpenedAt = new Date((nowUnix - 2 * 3600) * 1000).toISOString() // 2 hours ago
    const lastOpenedAtUnix = Math.floor(new Date(lastOpenedAt).getTime() / 1000)

    // Down event started 1.5h ago, lasted 22 min (1320s), so recovered 1.5h - 22min ago
    const downEventDatetime = nowUnix - 90 * 60 // 90 min ago
    const duration = 22 * 60 // 22 minutes = 1320 seconds
    const recoveryTime = downEventDatetime + duration // well in the past — recovered

    // log_types=1-2: includes both down(1) and up(2) events; newest-first
    const monitors = [
      {
        id: 1,
        friendly_name: 'MyApp',
        url: 'https://myapp.com',
        status: 2, // currently up
        logs: [
          // type=2 (recovery log) — newest first
          { type: 2, datetime: recoveryTime, duration: 3600 },
          // type=1 (down log) — after lastOpenedAt, so in-window
          { type: 1, datetime: downEventDatetime, duration },
        ],
      },
    ]

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse(monitors),
    }))

    const { uptimeProvider } = await import('./uptime.js')
    const data = await uptimeProvider.fetch(lastOpenedAt)

    expect(data.digest).toHaveLength(1)
    const entry = data.digest[0]
    expect(entry.type).toBe('recovered')
    expect(entry.monitorName).toBe('MyApp')
    expect(entry.durationSeconds).toBe(1320)
    expect(entry.recoveredAt).toBe(recoveryTime)
  })

  it('does NOT use type=2 (recovery) log duration for digest (Pitfall 3)', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    const nowUnix = 1751364000
    vi.setSystemTime(new Date(nowUnix * 1000))

    const lastOpenedAt = new Date((nowUnix - 2 * 3600) * 1000).toISOString()

    const downDatetime = nowUnix - 90 * 60
    const downDuration = 1320 // 22 min
    const recoveryTime = downDatetime + downDuration

    const monitors = [
      {
        id: 1,
        friendly_name: 'SiteX',
        url: 'https://sitex.com',
        status: 2,
        logs: [
          // type=2 has a huge up-duration (days) — must NOT be used for outage length
          { type: 2, datetime: recoveryTime, duration: 86400 * 7 },
          { type: 1, datetime: downDatetime, duration: downDuration },
        ],
      },
    ]

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse(monitors),
    }))

    const { uptimeProvider } = await import('./uptime.js')
    const data = await uptimeProvider.fetch(lastOpenedAt)

    expect(data.digest).toHaveLength(1)
    expect(data.digest[0].durationSeconds).toBe(1320) // from type=1 only
  })
})

// ─── UP-02: Digest — ongoing outage ──────────────────────────────────────────

describe('UP-02 — digest: ongoing outage', () => {
  it('ongoing outage in-window: monitor at status 9 with type=1 log after lastOpenedAt → "ongoing" entry', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    const nowUnix = 1751364000
    vi.setSystemTime(new Date(nowUnix * 1000))

    const lastOpenedAt = new Date((nowUnix - 2 * 3600) * 1000).toISOString()

    // Down event 30 min ago, duration set far in future so recovery > now → ongoing
    const downDatetime = nowUnix - 30 * 60
    const downDuration = 24 * 3600 // artificially long so recoveryTime > now

    const monitors = [
      {
        id: 1,
        friendly_name: 'CriticalService',
        url: 'https://critical.com',
        status: 9, // still down
        logs: [
          { type: 1, datetime: downDatetime, duration: downDuration },
        ],
      },
    ]

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse(monitors),
    }))

    const { uptimeProvider } = await import('./uptime.js')
    const data = await uptimeProvider.fetch(lastOpenedAt)

    expect(data.digest).toHaveLength(1)
    const entry = data.digest[0]
    expect(entry.type).toBe('ongoing')
    expect(entry.monitorName).toBe('CriticalService')
    expect(entry.outageStartedAt).toBe(downDatetime)
    // elapsedSeconds should be ~30 min
    expect(entry.elapsedSeconds).toBe(30 * 60)
  })

  it('D-04 edge case: monitor at status 8 whose type=1 log started BEFORE lastOpenedAt still yields one "ongoing" entry', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    const nowUnix = 1751364000
    vi.setSystemTime(new Date(nowUnix * 1000))

    const lastOpenedAt = new Date((nowUnix - 1 * 3600) * 1000).toISOString() // 1 hour ago
    const lastOpenedAtUnix = Math.floor(new Date(lastOpenedAt).getTime() / 1000)

    // Down event started 2 hours ago — BEFORE lastOpenedAt window
    const downDatetime = nowUnix - 2 * 3600

    const monitors = [
      {
        id: 1,
        friendly_name: 'OldOutage',
        url: 'https://old.com',
        status: 8, // still down (status 8)
        logs: [
          // This log is BEFORE lastOpenedAt → would be filtered out by datetime check
          { type: 1, datetime: downDatetime, duration: 24 * 3600 },
        ],
      },
    ]

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse(monitors),
    }))

    const { uptimeProvider } = await import('./uptime.js')
    const data = await uptimeProvider.fetch(lastOpenedAt)

    // D-04: must still surface as ongoing even though outage started before window
    expect(data.digest).toHaveLength(1)
    expect(data.digest[0].type).toBe('ongoing')
    expect(data.digest[0].monitorName).toBe('OldOutage')
    expect(data.digest[0].outageStartedAt).toBe(downDatetime) // from most recent type=1 log
  })
})

// ─── UP-02: Digest — clean session ───────────────────────────────────────────

describe('UP-02 — digest: clean session', () => {
  it('no type=1 logs after lastOpenedAt and no monitor currently down → empty digest', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    const nowUnix = 1751364000
    vi.setSystemTime(new Date(nowUnix * 1000))

    const lastOpenedAt = new Date((nowUnix - 1 * 3600) * 1000).toISOString() // 1 hour ago

    // All logs are older than lastOpenedAt, all monitors currently up
    const monitors = [
      {
        id: 1,
        friendly_name: 'GoodSite',
        url: 'https://good.com',
        status: 2, // up
        logs: [
          // Old logs — before lastOpenedAt
          { type: 1, datetime: nowUnix - 3 * 3600, duration: 300 },
          { type: 2, datetime: nowUnix - 3 * 3600 + 300, duration: 3600 },
        ],
      },
    ]

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse(monitors),
    }))

    const { uptimeProvider } = await import('./uptime.js')
    const data = await uptimeProvider.fetch(lastOpenedAt)

    expect(data.digest).toHaveLength(0)
  })
})

// ─── UP-02: Digest — sort order ──────────────────────────────────────────────

describe('UP-02 — digest: most-recent-first sort order', () => {
  it('multiple digest entries are sorted by sortKey descending (most-recent-first)', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    const nowUnix = 1751364000
    vi.setSystemTime(new Date(nowUnix * 1000))

    const lastOpenedAt = new Date((nowUnix - 4 * 3600) * 1000).toISOString() // 4 hours ago

    // Two monitors, both had outages in the window
    // Monitor B outage was more recent than Monitor A
    const aDownDatetime = nowUnix - 3 * 3600  // 3 hours ago
    const aRecovery = aDownDatetime + 600      // recovered after 10 min

    const bDownDatetime = nowUnix - 1 * 3600  // 1 hour ago
    const bRecovery = bDownDatetime + 1200     // recovered after 20 min

    const monitors = [
      {
        id: 1,
        friendly_name: 'MonitorA',
        url: 'https://a.com',
        status: 2,
        logs: [
          { type: 2, datetime: aRecovery, duration: 3600 },
          { type: 1, datetime: aDownDatetime, duration: 600 },
        ],
      },
      {
        id: 2,
        friendly_name: 'MonitorB',
        url: 'https://b.com',
        status: 2,
        logs: [
          { type: 2, datetime: bRecovery, duration: 1800 },
          { type: 1, datetime: bDownDatetime, duration: 1200 },
        ],
      },
    ]

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse(monitors),
    }))

    const { uptimeProvider } = await import('./uptime.js')
    const data = await uptimeProvider.fetch(lastOpenedAt)

    expect(data.digest).toHaveLength(2)
    // MonitorB recovered more recently → must appear first
    expect(data.digest[0].monitorName).toBe('MonitorB')
    expect(data.digest[1].monitorName).toBe('MonitorA')
  })
})

// ─── UP-03: Cache TTL ─────────────────────────────────────────────────────────

describe('UP-03 — cache: getOrFetch(60_000)', () => {
  it('two getOrFetch(60_000) calls within 60s invoke mocked fetch exactly once', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    const nowUnix = 1751364000
    vi.setSystemTime(new Date(nowUnix * 1000))

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse([]),
    })
    vi.stubGlobal('fetch', mockFetch)

    const { uptimeProvider } = await import('./uptime.js')

    const lastOpenedAt = new Date((nowUnix - 3600) * 1000).toISOString()

    // First call — should invoke fetch
    await uptimeProvider.getOrFetch(60_000, lastOpenedAt)
    // Advance time by 30 seconds — still within 60s TTL
    vi.advanceTimersByTime(30_000)
    // Second call — should NOT invoke fetch again
    await uptimeProvider.getOrFetch(60_000, lastOpenedAt)

    // fetch (global) is called once for UptimeRobot; called once total
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })

  it('getOrFetch(60_000) re-fetches after advancing time past 60s', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    const nowUnix = 1751364000
    vi.setSystemTime(new Date(nowUnix * 1000))

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse([]),
    })
    vi.stubGlobal('fetch', mockFetch)

    const { uptimeProvider } = await import('./uptime.js')
    const lastOpenedAt = new Date((nowUnix - 3600) * 1000).toISOString()

    // First call
    await uptimeProvider.getOrFetch(60_000, lastOpenedAt)
    expect(mockFetch).toHaveBeenCalledTimes(1)

    // Advance time past 60s TTL
    vi.advanceTimersByTime(61_000)
    // Second call — cache is stale, should re-fetch
    await uptimeProvider.getOrFetch(60_000, lastOpenedAt)
    expect(mockFetch).toHaveBeenCalledTimes(2)
  })

  it('singleton uptimeProvider is reused between getOrFetch calls (cache survives)', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    vi.setSystemTime(new Date(1751364000 * 1000))

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse([]),
    })
    vi.stubGlobal('fetch', mockFetch)

    // Import twice — should get the same singleton
    const mod1 = await import('./uptime.js')
    const mod2 = await import('./uptime.js')

    expect(mod1.uptimeProvider).toBe(mod2.uptimeProvider)
  })
})

// ─── UP-03 / Security: No API key ─────────────────────────────────────────────

describe('UP-03 — no API key handling', () => {
  it('without uptimeRobotApiKey, fetch resolves to empty sentinel without calling global fetch', async () => {
    // Write secrets.json WITHOUT uptimeRobotApiKey
    writeFileSync(join(tempDir, 'secrets.json'), JSON.stringify({}))

    const mockFetch = vi.fn()
    vi.stubGlobal('fetch', mockFetch)

    const { uptimeProvider } = await import('./uptime.js')
    const data = await uptimeProvider.fetch(null)

    expect(data.monitors).toEqual([])
    expect(data.digest).toEqual([])
    expect(data.lastOpenedAt).toBeNull()
    // CR-02: no-key sentinel must carry configured:false so client shows ConfigBlock
    expect(data.configured).toBe(false)
    // Must NOT have called the global fetch (no API call made)
    expect(mockFetch).not.toHaveBeenCalled()
  })
})

// ─── CR-01: Digest freshness — cache window must not affect digest content ────

describe('CR-01 — digest freshness: different lastOpenedAt within TTL yields correct digest', () => {
  it('two getOrFetch calls with different lastOpenedAt within 60s TTL each get their own digest (API called only once)', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    const nowUnix = 1751364000
    vi.setSystemTime(new Date(nowUnix * 1000))

    // Two monitors had outages at different times:
    // - MonitorA outage 3h ago (before the earlier window T0 = 4h ago, but also before T1 = 1.5h ago)
    // - MonitorB outage 2h ago (before T1 = 1.5h ago, but within T0 = 4h ago)
    // - MonitorC outage 1h ago (within BOTH T0 and T1)
    const monitorADown = nowUnix - 3 * 3600  // 3h ago
    const monitorARecovery = monitorADown + 600 // recovered 10min later

    const monitorBDown = nowUnix - 2 * 3600  // 2h ago
    const monitorBRecovery = monitorBDown + 900 // recovered 15min later

    const monitorCDown = nowUnix - 1 * 3600  // 1h ago
    const monitorCRecovery = monitorCDown + 1200 // recovered 20min later

    const monitors = [
      {
        id: 1, friendly_name: 'MonitorA', url: 'https://a.com', status: 2,
        logs: [
          { type: 2, datetime: monitorARecovery, duration: 3600 },
          { type: 1, datetime: monitorADown, duration: 600 },
        ],
      },
      {
        id: 2, friendly_name: 'MonitorB', url: 'https://b.com', status: 2,
        logs: [
          { type: 2, datetime: monitorBRecovery, duration: 3600 },
          { type: 1, datetime: monitorBDown, duration: 900 },
        ],
      },
      {
        id: 3, friendly_name: 'MonitorC', url: 'https://c.com', status: 2,
        logs: [
          { type: 2, datetime: monitorCRecovery, duration: 3600 },
          { type: 1, datetime: monitorCDown, duration: 1200 },
        ],
      },
    ]

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse(monitors),
    })
    vi.stubGlobal('fetch', mockFetch)

    const { uptimeProvider } = await import('./uptime.js')

    // T0 = 4 hours ago — sees outages from MonitorA, MonitorB, MonitorC
    const t0 = new Date((nowUnix - 4 * 3600) * 1000).toISOString()
    // T1 = 1.5 hours ago — sees only MonitorC's outage (MonitorA and MonitorB are before T1)
    const t1 = new Date((nowUnix - 1.5 * 3600) * 1000).toISOString()

    // First call with T0 — populates the raw monitor cache
    const result0 = await uptimeProvider.getOrFetch(60_000, t0)

    // Advance time by 30s — still within 60s TTL
    vi.advanceTimersByTime(30_000)

    // Second call with T1 — should recompute digest for T1 window WITHOUT re-calling UptimeRobot
    const result1 = await uptimeProvider.getOrFetch(60_000, t1)

    // Rate-limit safety: UptimeRobot API called only once (the cache hit path recomputes digest)
    expect(mockFetch).toHaveBeenCalledTimes(1)

    // T0 digest must include all 3 monitors
    const t0Names = result0.digest.map((e) => e.monitorName).sort()
    expect(t0Names).toEqual(['MonitorA', 'MonitorB', 'MonitorC'])

    // T1 digest must include only MonitorC (A and B happened before T1)
    const t1Names = result1.digest.map((e) => e.monitorName)
    expect(t1Names).toEqual(['MonitorC'])

    // lastOpenedAt must match the requested window on each response
    expect(result0.lastOpenedAt).toBe(t0)
    expect(result1.lastOpenedAt).toBe(t1)
  })
})

// ─── Security: API key must not appear in returned data ───────────────────────

describe('Security — API key must not leak into UptimeData', () => {
  it('the api key value never appears in the returned UptimeData', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    vi.setSystemTime(new Date(1751364000 * 1000))

    const monitors = [
      { id: 1, friendly_name: 'Site', url: 'https://site.com', status: 2, logs: [] },
    ]

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => makeUptimeRobotResponse(monitors),
    }))

    const { uptimeProvider } = await import('./uptime.js')
    const data = await uptimeProvider.fetch(null)

    const serialized = JSON.stringify(data)
    expect(serialized).not.toContain(TEST_API_KEY)
  })

  it('error messages from API failures do not interpolate the api key', async () => {
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: TEST_API_KEY }),
    )

    // Simulate a 429 from UptimeRobot
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ stat: 'fail', error: { message: 'Rate limit' } }),
    }))

    const { uptimeProvider } = await import('./uptime.js')

    let thrownMessage = ''
    try {
      await uptimeProvider.fetch(null)
    } catch (e) {
      thrownMessage = (e as Error).message
    }

    expect(thrownMessage).not.toContain(TEST_API_KEY)
    expect(thrownMessage).toContain('rate limit')
  })
})
