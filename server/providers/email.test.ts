/**
 * server/providers/email.test.ts — RED stubs for EM-01, EM-02.
 *
 * These tests will FAIL with "Cannot find module './email.js'" until Plan 03
 * implements server/providers/email.ts.
 *
 * Covers:
 *   EM-01: EmailProvider returns ~25 emails with from/subject/snippet
 *   EM-02: Unread count comes from labels.get(INBOX).messagesUnread, not list count
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const MOCK_EMAILS = Array.from({ length: 3 }, (_, i) => ({
  id: `msg-${i}`,
  payload: {
    headers: [
      { name: 'From', value: `sender${i}@example.com` },
      { name: 'Subject', value: `Test Subject ${i}` },
      { name: 'Date', value: new Date().toISOString() },
    ],
  },
  snippet: `Email snippet ${i}`,
  labelIds: ['UNREAD', 'INBOX'],
  internalDate: String(Date.now() - i * 1000),
}))

// Mock googleapis to return predictable email data
vi.mock('googleapis', () => ({
  google: {
    auth: {
      OAuth2: vi.fn().mockImplementation(() => ({
        setCredentials: vi.fn(),
        on: vi.fn(),
        getPassword: vi.fn().mockReturnValue('mock-refresh-token'),
      })),
    },
    gmail: vi.fn().mockReturnValue({
      users: {
        messages: {
          list: vi.fn().mockResolvedValue({
            data: {
              messages: MOCK_EMAILS.map((m) => ({ id: m.id })),
            },
          }),
          get: vi.fn().mockImplementation(({ id }: { id: string }) =>
            Promise.resolve({ data: MOCK_EMAILS.find((m) => m.id === id) })
          ),
        },
        labels: {
          // EM-02: unread count comes from labels.get(INBOX).messagesUnread
          get: vi.fn().mockResolvedValue({
            data: { messagesUnread: 42 },
          }),
        },
      },
    }),
    calendar: vi.fn(),
  },
}))

// Mock @napi-rs/keyring
vi.mock('@napi-rs/keyring', () => ({
  Entry: vi.fn().mockImplementation(() => ({
    getPassword: vi.fn().mockReturnValue('mock-refresh-token'),
    setPassword: vi.fn(),
    deletePassword: vi.fn(),
  })),
}))

let tempDir: string

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-email-test-'))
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

describe('EM-01: EmailProvider.fetch() returns email list', () => {
  it('returns emails array with from/subject/snippet fields', async () => {
    // Will fail until server/providers/email.ts is implemented (Plan 03)
    const { emailProvider } = await import('./email.js')
    const data = await emailProvider.fetch()
    expect(Array.isArray(data.emails)).toBe(true)
    expect(data.emails.length).toBeGreaterThan(0)
    expect(data.emails[0]).toHaveProperty('from')
    expect(data.emails[0]).toHaveProperty('subject')
    expect(data.emails[0]).toHaveProperty('snippet')
    expect(data.emails[0]).toHaveProperty('id')
  })

  it('returns authenticated: true when refresh token is present', async () => {
    const { emailProvider } = await import('./email.js')
    const data = await emailProvider.fetch()
    expect(data.authenticated).toBe(true)
  })
})

describe('EM-02: Unread count from labels.get(INBOX)', () => {
  it('unreadCount matches messagesUnread from INBOX label, not email list length', async () => {
    const { emailProvider } = await import('./email.js')
    const data = await emailProvider.fetch()
    // Mock returns 42 from labels.get — this is the true count even though only 3 emails are listed
    expect(data.unreadCount).toBe(42)
    expect(data.emails.length).toBe(3)
  })
})
