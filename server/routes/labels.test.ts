/**
 * server/routes/labels.test.ts — WR-05 coverage for GET /api/labels.
 *
 * Covers:
 *   WR-05: invalid_grant/401 → { error: 'AUTH_ERROR' } with 401 (panel Reconnect)
 *   WR-05: non-auth failure → generic message, never the raw googleapis err.message
 *   Happy path: returns labels array
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const mockLabelsList = vi.fn().mockResolvedValue({
  data: { labels: [{ id: 'Label_1', name: 'Work' }] },
})

vi.mock('googleapis', () => ({
  google: {
    auth: {
      OAuth2: vi.fn().mockImplementation(function (this: {
        setCredentials: ReturnType<typeof vi.fn>
        on: ReturnType<typeof vi.fn>
        generateAuthUrl: ReturnType<typeof vi.fn>
      }) {
        this.setCredentials = vi.fn()
        this.on = vi.fn()
        this.generateAuthUrl = vi.fn().mockReturnValue('https://accounts.google.com/mock')
      }),
    },
    gmail: vi.fn().mockReturnValue({
      users: {
        labels: {
          list: mockLabelsList,
        },
      },
    }),
    calendar: vi.fn(),
  },
}))

vi.mock('@napi-rs/keyring', () => ({
  Entry: vi.fn().mockImplementation(function (this: {
    getPassword: ReturnType<typeof vi.fn>
    setPassword: ReturnType<typeof vi.fn>
    deletePassword: ReturnType<typeof vi.fn>
  }) {
    this.getPassword = vi.fn().mockReturnValue('mock-refresh-token')
    this.setPassword = vi.fn()
    this.deletePassword = vi.fn()
  }),
}))

// Mock the DB client so tests don't need an actual SQLite file with the google_tokens table.
vi.mock('../db/client.js', () => ({
  db: {
    select: vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({
          get: vi.fn().mockReturnValue(null),
        }),
      }),
    }),
    insert: vi.fn().mockReturnValue({
      values: vi.fn().mockReturnValue({
        onConflictDoUpdate: vi.fn().mockReturnValue({ run: vi.fn() }),
        run: vi.fn(),
      }),
    }),
  },
}))

let tempDir: string

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-labels-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempDir
  vi.resetModules()
  mockLabelsList.mockClear()
  mockLabelsList.mockResolvedValue({ data: { labels: [{ id: 'Label_1', name: 'Work' }] } })
})

afterEach(() => {
  delete process.env.DAILYDASH_CONFIG_DIR
  try {
    rmSync(tempDir, { recursive: true, force: true })
  } catch {
    // best-effort
  }
})

describe('GET /labels happy path', () => {
  it('returns the labels array', async () => {
    const { labelsRoute } = await import('./labels.js')
    const req = new Request('http://localhost:4000/labels')
    const res = await labelsRoute.fetch(req)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { labels: Array<{ id: string; name: string }> }
    expect(body.labels).toHaveLength(1)
    expect(body.labels[0].name).toBe('Work')
  })
})

describe('WR-05: labels auth-error classification + sanitization', () => {
  it('classifies invalid_grant as AUTH_ERROR with a 401', async () => {
    mockLabelsList.mockRejectedValueOnce(new Error('invalid_grant'))
    const { labelsRoute } = await import('./labels.js')
    const req = new Request('http://localhost:4000/labels')
    const res = await labelsRoute.fetch(req)
    expect(res.status).toBe(401)
    const body = (await res.json()) as { labels: unknown[]; error: string }
    expect(body.error).toBe('AUTH_ERROR')
    expect(body.labels).toEqual([])
  })

  it('does not leak the raw googleapis error message for non-auth failures', async () => {
    mockLabelsList.mockRejectedValueOnce(new Error('Backend Error: secret-internal-detail'))
    const { labelsRoute } = await import('./labels.js')
    const req = new Request('http://localhost:4000/labels')
    const res = await labelsRoute.fetch(req)
    expect(res.status).toBe(500)
    const body = (await res.json()) as { labels: unknown[]; error: string }
    expect(body.error).not.toContain('secret-internal-detail')
    expect(body.error).not.toContain('Backend Error')
  })
})
