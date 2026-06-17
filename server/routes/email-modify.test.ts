/**
 * server/routes/email-modify.test.ts — RED stubs for EM-03, EM-04, EM-05.
 *
 * These tests will FAIL with "Cannot find module './email-modify.js'" until Plan 03
 * implements server/routes/email-modify.ts.
 *
 * Covers:
 *   EM-03: Archive → messages.modify removeLabelIds: ['INBOX']
 *   EM-04: Mark-read → messages.modify removeLabelIds: ['UNREAD']
 *   EM-05: Apply-label → messages.modify addLabelIds: [id]
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const mockModify = vi.fn().mockResolvedValue({ data: {} })

vi.mock('googleapis', () => ({
  google: {
    auth: {
      // Must use regular function so `new google.auth.OAuth2(...)` is constructable in vitest 4.x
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
        messages: {
          modify: mockModify,
        },
      },
    }),
    calendar: vi.fn(),
  },
}))

vi.mock('@napi-rs/keyring', () => ({
  // Must use regular function so `new Entry(...)` is constructable in vitest 4.x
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
// oauth.ts calls db.select().from(googleTokens) when loading cached access tokens.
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
        onConflictDoUpdate: vi.fn().mockReturnValue({
          run: vi.fn(),
        }),
        run: vi.fn(),
      }),
    }),
  },
}))

let tempDir: string

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-email-modify-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempDir
  vi.resetModules()
  mockModify.mockClear()
})

afterEach(() => {
  delete process.env.DAILYDASH_CONFIG_DIR
  try {
    rmSync(tempDir, { recursive: true, force: true })
  } catch {
    // best-effort
  }
})

describe('EM-03: Archive action', () => {
  it('calls messages.modify with removeLabelIds: ["INBOX"]', async () => {
    // Will fail until server/routes/email-modify.ts is implemented (Plan 03)
    const { emailModifyRoute } = await import('./email-modify.js')
    const req = new Request('http://localhost:4000/api/email/modify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'msg-123', action: 'archive' }),
    })
    const res = await emailModifyRoute.fetch(req)
    expect(res.status).toBe(200)
    const body = await res.json() as { ok: boolean }
    expect(body.ok).toBe(true)
    expect(mockModify).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'me',
        id: 'msg-123',
        requestBody: expect.objectContaining({
          removeLabelIds: ['INBOX'],
        }),
      })
    )
  })
})

describe('EM-04: Mark-read action', () => {
  it('calls messages.modify with removeLabelIds: ["UNREAD"]', async () => {
    const { emailModifyRoute } = await import('./email-modify.js')
    const req = new Request('http://localhost:4000/api/email/modify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'msg-456', action: 'mark-read' }),
    })
    const res = await emailModifyRoute.fetch(req)
    expect(res.status).toBe(200)
    expect(mockModify).toHaveBeenCalledWith(
      expect.objectContaining({
        requestBody: expect.objectContaining({
          removeLabelIds: ['UNREAD'],
        }),
      })
    )
  })
})

describe('EM-05: Apply-label action', () => {
  it('calls messages.modify with addLabelIds: [labelId]', async () => {
    const { emailModifyRoute } = await import('./email-modify.js')
    const req = new Request('http://localhost:4000/api/email/modify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'msg-789', action: 'apply-label', labelId: 'Label_1234567890' }),
    })
    const res = await emailModifyRoute.fetch(req)
    expect(res.status).toBe(200)
    expect(mockModify).toHaveBeenCalledWith(
      expect.objectContaining({
        requestBody: expect.objectContaining({
          addLabelIds: ['Label_1234567890'],
        }),
      })
    )
  })
})

describe('WR-05: auth-error classification + error sanitization', () => {
  it('classifies invalid_grant as AUTH_ERROR with a 401 (panel can render Reconnect)', async () => {
    mockModify.mockRejectedValueOnce(new Error('invalid_grant'))
    const { emailModifyRoute } = await import('./email-modify.js')
    const req = new Request('http://localhost:4000/api/email/modify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'msg-1', action: 'archive' }),
    })
    const res = await emailModifyRoute.fetch(req)
    expect(res.status).toBe(401)
    const body = (await res.json()) as { ok: boolean; error: string }
    expect(body.ok).toBe(false)
    expect(body.error).toBe('AUTH_ERROR')
  })

  it('does not leak the raw googleapis error message for non-auth failures', async () => {
    mockModify.mockRejectedValueOnce(new Error('Quota exceeded: secret-internal-detail'))
    const { emailModifyRoute } = await import('./email-modify.js')
    const req = new Request('http://localhost:4000/api/email/modify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'msg-2', action: 'mark-read' }),
    })
    const res = await emailModifyRoute.fetch(req)
    expect(res.status).toBe(500)
    const body = (await res.json()) as { ok: boolean; error: string }
    expect(body.ok).toBe(false)
    expect(body.error).not.toContain('secret-internal-detail')
    expect(body.error).not.toContain('Quota exceeded')
  })
})
