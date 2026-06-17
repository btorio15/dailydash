/**
 * server/auth/oauth.test.ts — RED stubs for AUTH-01 + AUTH-02.
 *
 * These tests will FAIL with "Cannot find module './oauth.js'" until Plan 02
 * implements server/auth/oauth.ts. They must never fail with a SyntaxError
 * in this file — only the import of the not-yet-implemented module fails.
 *
 * Covers:
 *   AUTH-01: generateAuthUrl produces correct scopes + access_type=offline
 *   AUTH-02: OAuth2Client.on('tokens') fires → updates SQLite access token
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Mock googleapis so tests never call Google APIs.
// OAuth2 uses a regular function (not an arrow function) so it is constructable
// with `new google.auth.OAuth2(...)` in vitest 4.x.
vi.mock('googleapis', () => ({
  google: {
    auth: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      OAuth2: vi.fn().mockImplementation(function (this: any, _clientId: unknown, _secret: unknown, _redirect: unknown) {
        const listeners: Record<string, ((...args: unknown[]) => void)[]> = {}
        this.generateAuthUrl = vi.fn().mockImplementation((opts: Record<string, unknown>) => {
          // Return a URL that encodes the options so tests can assert them
          const scopes = Array.isArray(opts.scope) ? opts.scope.join(' ') : opts.scope
          return `https://accounts.google.com/o/oauth2/v2/auth?access_type=${opts.access_type}&scope=${encodeURIComponent(scopes as string)}`
        })
        this.setCredentials = vi.fn()
        this.on = vi.fn().mockImplementation((event: string, cb: (...args: unknown[]) => void) => {
          if (!listeners[event]) listeners[event] = []
          listeners[event].push(cb)
        })
        this.emit = vi.fn().mockImplementation((event: string, ...args: unknown[]) => {
          ;(listeners[event] ?? []).forEach((cb) => cb(...args))
        })
        this._listeners = listeners
      }),
    },
    gmail: vi.fn(),
    calendar: vi.fn(),
  },
}))

// Mock @napi-rs/keyring so tests never touch the macOS Keychain.
// Use a regular function (not an arrow function) so the mock is constructable
// with `new Entry(...)` in vitest 4.x (arrow functions throw "is not a constructor").
vi.mock('@napi-rs/keyring', () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Entry: vi.fn().mockImplementation(function (this: any) {
    this.getPassword = vi.fn().mockReturnValue(null)
    this.setPassword = vi.fn()
    this.deletePassword = vi.fn()
  }),
}))

let tempDir: string

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-oauth-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempDir
  vi.resetModules()
})

afterEach(() => {
  delete process.env.DAILYDASH_CONFIG_DIR
  try {
    rmSync(tempDir, { recursive: true, force: true })
  } catch {
    // best-effort
  }
})

describe('AUTH-01: generateAuthUrl', () => {
  it('includes gmail.modify scope', async () => {
    // This import will fail until server/auth/oauth.ts is implemented (Plan 02)
    const { createOAuth2Client } = await import('./oauth.js')
    const client = createOAuth2Client()
    const url = client.generateAuthUrl({ access_type: 'offline', scope: [] })
    expect(url).toContain('gmail.modify')
  })

  it('includes calendar.readonly scope', async () => {
    const { createOAuth2Client } = await import('./oauth.js')
    const client = createOAuth2Client()
    const url = client.generateAuthUrl({ access_type: 'offline', scope: [] })
    expect(url).toContain('calendar.readonly')
  })

  it('uses access_type=offline', async () => {
    const { createOAuth2Client } = await import('./oauth.js')
    const client = createOAuth2Client()
    const url = client.generateAuthUrl({ access_type: 'offline', scope: [] })
    expect(url).toContain('access_type=offline')
  })
})

describe('AUTH-02: token refresh event updates SQLite', () => {
  it('on("tokens") handler updates access_token in DB', async () => {
    // Will fail until oauth.ts + db integration is implemented
    const { getOAuth2Client } = await import('./oauth.js')
    const { db } = await import('../db/client.js')
    const { googleTokens } = await import('../db/schema.js')
    const { runMigrations } = await import('../db/migrate.js')

    runMigrations()

    const client = await getOAuth2Client()
    // Simulate googleapis emitting a token refresh event
    ;(client as unknown as { emit: (e: string, t: unknown) => void }).emit('tokens', {
      access_token: 'new-access-token',
      expiry_date: 9999999999000,
    })

    const rows = db.select().from(googleTokens).all()
    expect(rows.length).toBeGreaterThanOrEqual(1)
    expect(rows[0].accessToken).toBe('new-access-token')
  })
})
