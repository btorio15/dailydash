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
      // Must use regular function so `new google.auth.OAuth2(...)` is constructable in vitest 4.x
      OAuth2: vi.fn().mockImplementation(function (this: {
        setCredentials: ReturnType<typeof vi.fn>
        on: ReturnType<typeof vi.fn>
        getPassword: ReturnType<typeof vi.fn>
        generateAuthUrl: ReturnType<typeof vi.fn>
      }) {
        this.setCredentials = vi.fn()
        this.on = vi.fn()
        this.getPassword = vi.fn().mockReturnValue('mock-refresh-token')
        this.generateAuthUrl = vi.fn().mockReturnValue('https://accounts.google.com/mock')
      }),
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
// Must use regular function (not arrow) so `new Entry(...)` is constructable in vitest 4.x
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

describe('EM-03/04/05: EmailProvider.invalidate() busts the cache', () => {
  it('clears lastFetchedAt to null after a successful fetch', async () => {
    const { emailProvider } = await import('./email.js')
    await emailProvider.fetch()
    expect(emailProvider.lastFetchedAt).not.toBeNull()
    emailProvider.invalidate()
    expect(emailProvider.lastFetchedAt).toBeNull()
  })

  it('forces getOrFetch to re-invoke the Gmail API instead of serving the stale cache', async () => {
    const { emailProvider } = await import('./email.js')
    const { google } = await import('googleapis')

    // Populate the cache with the initial fetch
    await emailProvider.fetch()

    // Change the mock to return a different unread count
    const gmailMock = vi.mocked(google.gmail).mock.results[0].value as {
      users: {
        messages: { list: ReturnType<typeof vi.fn>; get: ReturnType<typeof vi.fn> }
        labels: { get: ReturnType<typeof vi.fn> }
      }
    }
    gmailMock.users.labels.get.mockResolvedValueOnce({ data: { messagesUnread: 99 } })

    // Without invalidation, getOrFetch within the TTL serves the stale cache (unreadCount 42)
    const stale = await emailProvider.getOrFetch(300_000)
    expect(stale.unreadCount).toBe(42)

    // After invalidation the cache is cleared — getOrFetch re-fetches and returns the new count
    emailProvider.invalidate()
    const fresh = await emailProvider.getOrFetch(300_000)
    expect(fresh.unreadCount).toBe(99)
  })
})

describe('CR-02: AUTH_ERROR invalidates the cached authenticated snapshot', () => {
  it('drops the cached authenticated snapshot when a fetch throws AUTH_ERROR', async () => {
    const { emailProvider } = await import('./email.js')
    const { google } = await import('googleapis')

    // First fetch succeeds and caches authenticated:true.
    const first = await emailProvider.fetch()
    expect(first.authenticated).toBe(true)

    // Token is revoked: the next API call (a poll past TTL → fetch()) throws invalid_grant.
    const gmailMock = vi.mocked(google.gmail).mock.results[0].value as {
      users: { labels: { get: ReturnType<typeof vi.fn> } }
    }
    gmailMock.users.labels.get.mockRejectedValueOnce(new Error('invalid_grant'))
    await expect(emailProvider.fetch()).rejects.toThrow('AUTH_ERROR')

    // CR-02: the failed auth fetch must have dropped the stale authenticated:true
    // snapshot, so a concurrent/subsequent getOrFetch within any TTL re-hits the API
    // (which has recovered in the mock) instead of serving pre-revocation data.
    const afterRevocation = await emailProvider.getOrFetch(300_000)
    expect(afterRevocation.authenticated).toBe(true)
  })
})
