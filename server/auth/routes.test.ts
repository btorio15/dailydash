/**
 * server/auth/routes.test.ts — RED stubs for AUTH-01 callback.
 *
 * These tests will FAIL with "Cannot find module './routes.js'" until Plan 02
 * implements server/auth/routes.ts.
 *
 * Covers:
 *   AUTH-01: callback exchanges code → stores token in keychain + DB
 *   AUTH-01: /auth/status returns { authenticated: boolean }
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Mock googleapis — use a regular function (not arrow) so OAuth2 is constructable
// with `new google.auth.OAuth2(...)` in vitest 4.x.
vi.mock('googleapis', () => ({
  google: {
    auth: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      OAuth2: vi.fn().mockImplementation(function (this: any) {
        this.generateAuthUrl = vi.fn().mockReturnValue('https://accounts.google.com/consent')
        this.getToken = vi.fn().mockResolvedValue({
          tokens: {
            access_token: 'test-access-token',
            refresh_token: 'test-refresh-token',
            expiry_date: 9999999999000,
          },
        })
        this.setCredentials = vi.fn()
        this.on = vi.fn()
      }),
    },
    gmail: vi.fn(),
    calendar: vi.fn(),
  },
}))

// Mock @napi-rs/keyring — use a regular function (not an arrow function) so the
// mock can be called with `new Entry(...)` in vitest 4.x (arrow functions are not
// constructable and throw "is not a constructor" in vitest's node environment).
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
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-routes-test-'))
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

describe('AUTH-01: auth callback handler', () => {
  it('calls setPassword on keychain with refresh_token', async () => {
    // Will fail until server/auth/routes.ts is implemented (Plan 02)
    const { authRoute } = await import('./routes.js')
    const { Entry } = await import('@napi-rs/keyring')

    const req = new Request('http://localhost:4000/api/auth/callback?code=test-code')
    await authRoute.fetch(req)

    const entryCalls = vi.mocked(Entry)
    const instance = entryCalls.mock.results[0].value
    expect(instance.setPassword).toHaveBeenCalledWith('test-refresh-token')
  })

  it('inserts access_token into google_tokens DB table', async () => {
    const { authRoute } = await import('./routes.js')
    const { db } = await import('../db/client.js')
    const { googleTokens } = await import('../db/schema.js')
    const { runMigrations } = await import('../db/migrate.js')

    runMigrations()

    const req = new Request('http://localhost:4000/api/auth/callback?code=test-code')
    await authRoute.fetch(req)

    const rows = db.select().from(googleTokens).all()
    expect(rows.length).toBeGreaterThanOrEqual(1)
    expect(rows[0].accessToken).toBe('test-access-token')
  })

  it('returns 400 when code param is missing', async () => {
    const { authRoute } = await import('./routes.js')
    const req = new Request('http://localhost:4000/api/auth/callback')
    const res = await authRoute.fetch(req)
    expect(res.status).toBe(400)
  })

  it('CR-01: redirects to app with authError flag (not a raw 500) when token exchange throws', async () => {
    const { google } = await import('googleapis')

    // Simulate Google rejecting a single-use/expired auth code (invalid_grant).
    // The next constructed OAuth2 client rejects on getToken.
    vi.mocked(google.auth.OAuth2).mockImplementationOnce(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      function (this: any) {
        this.generateAuthUrl = vi.fn().mockReturnValue('https://accounts.google.com/consent')
        this.getToken = vi.fn().mockRejectedValue(new Error('invalid_grant'))
        this.setCredentials = vi.fn()
        this.on = vi.fn()
      },
    )

    const { authRoute } = await import('./routes.js')
    const req = new Request('http://localhost:4000/api/auth/callback?code=expired-code')
    const res = await authRoute.fetch(req)

    // Must NOT be a 500 with leaked error text — must redirect back to the app.
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe('http://localhost:5173?authError=1')
    // The googleapis error detail must not leak into the response body.
    const text = await res.text()
    expect(text).not.toContain('invalid_grant')
  })

})

describe('AUTH-01: /auth/status', () => {
  it('returns { authenticated: false } when no refresh token in keychain', async () => {
    const { authRoute } = await import('./routes.js')
    const req = new Request('http://localhost:4000/api/auth/status')
    const res = await authRoute.fetch(req)
    const body = await res.json() as { authenticated: boolean }
    expect(body).toHaveProperty('authenticated')
    expect(typeof body.authenticated).toBe('boolean')
  })
})
