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
      OAuth2: vi.fn().mockImplementation(() => ({
        setCredentials: vi.fn(),
        on: vi.fn(),
      })),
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
  Entry: vi.fn().mockImplementation(() => ({
    getPassword: vi.fn().mockReturnValue('mock-refresh-token'),
    setPassword: vi.fn(),
    deletePassword: vi.fn(),
  })),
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
