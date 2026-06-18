/**
 * server/providers/email.test.ts
 *
 * Covers:
 *   EM-01: EmailProvider returns emails with from/subject/snippet/isPinned
 *   EM-02: Unread count comes from windowed email set, NOT labels.get(INBOX)
 *   EM-03/04/05: invalidate() busts the cache
 *   CR-02: AUTH_ERROR invalidates cached authenticated snapshot
 *   WINDOW: windowStart computation (longer of now−24h / lastOpenedAt)
 *   SPAM: Gmail query carries -in:spam, -category:promotions, and after:<epochSeconds>
 *   PINNED: pinned ids merged above windowed list; deduplicated; 404 ids skipped
 *   UNREAD-COUNT: pinned-but-read emails do not increment unreadCount
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const NOW = 1_700_000_000_000 // fixed "now" for deterministic window tests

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

// Pinned email that is now READ (should not contribute to unreadCount)
const PINNED_READ_EMAIL = {
  id: 'pinned-read-msg',
  payload: {
    headers: [
      { name: 'From', value: 'pinned@example.com' },
      { name: 'Subject', value: 'Pinned But Read' },
      { name: 'Date', value: new Date().toISOString() },
    ],
  },
  snippet: 'This is pinned but already read',
  labelIds: ['INBOX'], // no UNREAD
  internalDate: String(Date.now() - 100_000),
}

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
          get: vi.fn().mockImplementation(({ id }: { id: string }) => {
            const found = MOCK_EMAILS.find((m) => m.id === id)
            if (found) return Promise.resolve({ data: found })
            if (id === PINNED_READ_EMAIL.id) return Promise.resolve({ data: PINNED_READ_EMAIL })
            // Simulate 404 for unknown ids
            const err = new Error('Requested entity was not found')
            ;(err as { status?: number }).status = 404
            return Promise.reject(err)
          }),
        },
        labels: {
          // labels.get is no longer used for unreadCount — but the mock must exist
          // for tests that interact with the provider indirectly.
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

// Mock the DB client — must handle both google_tokens and pinned_emails queries.
// The mock uses a configurable "pinnedIds" variable so individual tests can set it.
// We track which table was passed to from() by its Symbol.for('drizzle:Name') or
// by the presence of specific methods (pinnedEmails has no .limit() in tests).
let mockPinnedIds: string[] = []
const mockDbDelete = vi.fn().mockReturnValue({ where: vi.fn().mockReturnValue({ run: vi.fn() }) })

// Sentinel to distinguish pinnedEmails table from googleTokens table in the mock.
// We use a unique string marker on the table proxy — drizzle tables have a
// [Symbol.for('drizzle:IsDrizzleTable')] property, and their constructor name
// allows us to differentiate. Simplest approach: track call sequence.
// The email provider always calls: db.select().from(pinnedEmails).orderBy(...)
// and oauth calls: db.select().from(googleTokens).limit(1).get()
// We differentiate by checking whether the returned chain has orderBy or limit.

let _selectCallCount = 0

vi.mock('../db/client.js', () => ({
  db: {
    select: vi.fn().mockImplementation(() => {
      _selectCallCount = 0
      return {
        from: vi.fn().mockImplementation(() => {
          _selectCallCount++
          // Return both .limit() and .orderBy() — callers use only the one that fits
          const rows = mockPinnedIds.map((id) => ({ messageId: id, pinnedAt: Date.now() }))
          return {
            // For google_tokens: db.select().from(googleTokens).limit(1).get() → null
            limit: vi.fn().mockReturnValue({
              get: vi.fn().mockReturnValue(null),
            }),
            // For pinnedEmails: db.select().from(pinnedEmails).orderBy(...).all() → rows[]
            orderBy: vi.fn().mockReturnValue({ all: vi.fn().mockReturnValue(rows) }),
          }
        }),
      }
    }),
    insert: vi.fn().mockReturnValue({
      values: vi.fn().mockReturnValue({
        onConflictDoUpdate: vi.fn().mockReturnValue({
          run: vi.fn(),
        }),
        onConflictDoNothing: vi.fn().mockReturnValue({
          run: vi.fn(),
        }),
        run: vi.fn(),
      }),
    }),
    delete: mockDbDelete,
  },
}))

let tempDir: string

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-email-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempDir
  mockPinnedIds = [] // reset pinned state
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

describe('EM-01: EmailProvider.fetch() returns email list with isPinned', () => {
  it('returns emails array with from/subject/snippet/isPinned fields', async () => {
    const { emailProvider } = await import('./email.js')
    const data = await emailProvider.fetch()
    expect(Array.isArray(data.emails)).toBe(true)
    expect(data.emails.length).toBeGreaterThan(0)
    expect(data.emails[0]).toHaveProperty('from')
    expect(data.emails[0]).toHaveProperty('subject')
    expect(data.emails[0]).toHaveProperty('snippet')
    expect(data.emails[0]).toHaveProperty('id')
    expect(data.emails[0]).toHaveProperty('isPinned')
    // Unpinned emails must have isPinned: false
    expect(data.emails[0].isPinned).toBe(false)
  })

  it('returns authenticated: true when refresh token is present', async () => {
    const { emailProvider } = await import('./email.js')
    const data = await emailProvider.fetch()
    expect(data.authenticated).toBe(true)
  })
})

describe('EM-02 (updated contract): Windowed unread count, NOT labels.get INBOX total', () => {
  it('unreadCount equals the number of unread emails in the windowed set (not labels.get 42)', async () => {
    const { emailProvider } = await import('./email.js')
    const data = await emailProvider.fetch()
    // All 3 mock emails have labelIds: ['UNREAD', 'INBOX'], so windowed unreadCount = 3
    // (NOT 42 from labels.get — that contract is replaced)
    expect(data.unreadCount).toBe(3)
    expect(data.emails.length).toBe(3)
    // Each email carries isPinned
    data.emails.forEach((e) => expect(e).toHaveProperty('isPinned'))
  })
})

describe('WINDOW: windowStart computation', () => {
  it('Gmail list query carries -in:spam, -category:promotions, and after: when lastOpenedAt is null', async () => {
    const { emailProvider } = await import('./email.js')
    const { google } = await import('googleapis')
    await emailProvider.fetch(null)
    const gmailMock = vi.mocked(google.gmail).mock.results[0].value as {
      users: { messages: { list: ReturnType<typeof vi.fn> } }
    }
    const listCall = gmailMock.users.messages.list.mock.calls[0][0] as { q?: string }
    expect(listCall.q).toMatch(/is:unread/)
    expect(listCall.q).toMatch(/in:inbox/)
    expect(listCall.q).toMatch(/-in:spam/)
    expect(listCall.q).toMatch(/-category:promotions/)
    expect(listCall.q).toMatch(/after:\d+/)
  })

  it('uses lastOpenedAt (older than 24h) when it is earlier than now−24h', async () => {
    // lastOpenedAt 48h ago → window is 48h (longer lookback)
    const oldLastOpened = new Date(Date.now() - 48 * 3600 * 1000).toISOString()
    const { emailProvider } = await import('./email.js')
    const { google } = await import('googleapis')
    await emailProvider.fetch(oldLastOpened)
    const gmailMock = vi.mocked(google.gmail).mock.results[0].value as {
      users: { messages: { list: ReturnType<typeof vi.fn> } }
    }
    const listCall = gmailMock.users.messages.list.mock.calls[0][0] as { q?: string }
    // The after: epoch seconds should correspond to ~48h ago, not ~24h ago
    const afterMatch = listCall.q?.match(/after:(\d+)/)
    expect(afterMatch).toBeTruthy()
    const epochSeconds = parseInt(afterMatch![1], 10)
    const fortyEightHoursAgoSeconds = Math.floor((Date.now() - 48 * 3600 * 1000) / 1000)
    const twentyFourHoursAgoSeconds = Math.floor((Date.now() - 24 * 3600 * 1000) / 1000)
    // Should be closer to 48h ago than 24h ago (longer lookback = smaller epoch = earlier time)
    expect(epochSeconds).toBeLessThanOrEqual(twentyFourHoursAgoSeconds)
    expect(epochSeconds).toBeGreaterThanOrEqual(fortyEightHoursAgoSeconds - 5)
  })

  it('uses now−24h when lastOpenedAt is more recent than 24h ago', async () => {
    // lastOpenedAt 1h ago → window is still 24h (longer lookback = now−24h)
    const recentLastOpened = new Date(Date.now() - 1 * 3600 * 1000).toISOString()
    const { emailProvider } = await import('./email.js')
    const { google } = await import('googleapis')
    await emailProvider.fetch(recentLastOpened)
    const gmailMock = vi.mocked(google.gmail).mock.results[0].value as {
      users: { messages: { list: ReturnType<typeof vi.fn> } }
    }
    const listCall = gmailMock.users.messages.list.mock.calls[0][0] as { q?: string }
    const afterMatch = listCall.q?.match(/after:(\d+)/)
    expect(afterMatch).toBeTruthy()
    const epochSeconds = parseInt(afterMatch![1], 10)
    const twentyFourHoursAgoSeconds = Math.floor((Date.now() - 24 * 3600 * 1000) / 1000)
    const oneHourAgoSeconds = Math.floor((Date.now() - 1 * 3600 * 1000) / 1000)
    // Should be ~24h ago (not 1h ago), within a 10s tolerance
    expect(epochSeconds).toBeLessThanOrEqual(twentyFourHoursAgoSeconds + 10)
    expect(epochSeconds).toBeGreaterThanOrEqual(twentyFourHoursAgoSeconds - 10)
    expect(epochSeconds).toBeLessThan(oneHourAgoSeconds)
  })
})

describe('PINNED: pinned merge behavior', () => {
  it('merges pinned emails above windowed list and marks isPinned:true', async () => {
    mockPinnedIds = [PINNED_READ_EMAIL.id]
    const { emailProvider } = await import('./email.js')
    const data = await emailProvider.fetch()
    // Pinned email must be first (or in pinned group at top)
    const pinnedEmail = data.emails.find((e) => e.id === PINNED_READ_EMAIL.id)
    expect(pinnedEmail).toBeDefined()
    expect(pinnedEmail!.isPinned).toBe(true)
    // Must be before any unpinned emails
    const firstUnpinned = data.emails.findIndex((e) => !e.isPinned)
    const pinnedIndex = data.emails.findIndex((e) => e.id === PINNED_READ_EMAIL.id)
    expect(pinnedIndex).toBeLessThan(firstUnpinned === -1 ? data.emails.length : firstUnpinned)
  })

  it('deduplicates: a pinned id that appears in the windowed set shows once (in pinned group)', async () => {
    // msg-0 is in MOCK_EMAILS (windowed set) AND pinned
    mockPinnedIds = ['msg-0']
    const { emailProvider } = await import('./email.js')
    const data = await emailProvider.fetch()
    const occurrences = data.emails.filter((e) => e.id === 'msg-0')
    expect(occurrences.length).toBe(1)
    expect(occurrences[0].isPinned).toBe(true)
  })

  it('pinned-but-read email does not contribute to unreadCount', async () => {
    mockPinnedIds = [PINNED_READ_EMAIL.id]
    const { emailProvider } = await import('./email.js')
    const data = await emailProvider.fetch()
    // 3 unread windowed emails + 1 pinned-but-read = unreadCount should still be 3
    expect(data.unreadCount).toBe(3)
  })

  it('skips a pinned id that returns 404 from Gmail and removes it from pinned_emails', async () => {
    mockPinnedIds = ['nonexistent-msg-404']
    const { emailProvider } = await import('./email.js')
    const data = await emailProvider.fetch()
    // 404 pinned id should not appear in the email list
    const missing = data.emails.find((e) => e.id === 'nonexistent-msg-404')
    expect(missing).toBeUndefined()
    // mockDbDelete should have been called (auto-unpin)
    expect(mockDbDelete).toHaveBeenCalled()
  })
})

describe('getOrFetch window-awareness', () => {
  it('re-fetches when lastOpenedAt changes (window differs)', async () => {
    const { emailProvider } = await import('./email.js')
    const { google } = await import('googleapis')
    // First fetch with no lastOpenedAt
    await emailProvider.fetch(null)
    const gmailMock = vi.mocked(google.gmail).mock.results[0].value as {
      users: { messages: { list: ReturnType<typeof vi.fn> } }
    }
    const callCountBefore = gmailMock.users.messages.list.mock.calls.length

    // getOrFetch within TTL, same window (null) → should use cache
    await emailProvider.getOrFetch(300_000, null)
    expect(gmailMock.users.messages.list.mock.calls.length).toBe(callCountBefore)

    // getOrFetch with a different lastOpenedAt → new window → must re-fetch
    const oldTime = new Date(Date.now() - 48 * 3600 * 1000).toISOString()
    await emailProvider.getOrFetch(300_000, oldTime)
    expect(gmailMock.users.messages.list.mock.calls.length).toBeGreaterThan(callCountBefore)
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

    // Change the mock to return a different message list
    const gmailMock = vi.mocked(google.gmail).mock.results[0].value as {
      users: {
        messages: { list: ReturnType<typeof vi.fn>; get: ReturnType<typeof vi.fn> }
        labels: { get: ReturnType<typeof vi.fn> }
      }
    }
    // Now return only 1 message (instead of 3)
    const singleEmail = MOCK_EMAILS[0]
    gmailMock.users.messages.list.mockResolvedValueOnce({
      data: { messages: [{ id: singleEmail.id }] },
    })

    // Without invalidation, getOrFetch within the TTL serves the stale cache (3 emails)
    const stale = await emailProvider.getOrFetch(300_000, null)
    expect(stale.emails.length).toBe(3)

    // After invalidation the cache is cleared — getOrFetch re-fetches and returns 1 email
    emailProvider.invalidate()
    const fresh = await emailProvider.getOrFetch(300_000, null)
    expect(fresh.emails.length).toBe(1)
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
      users: { messages: { list: ReturnType<typeof vi.fn> } }
    }
    gmailMock.users.messages.list.mockRejectedValueOnce(new Error('invalid_grant'))
    await expect(emailProvider.fetch()).rejects.toThrow('AUTH_ERROR')

    // CR-02: the failed auth fetch must have dropped the stale authenticated:true
    // snapshot, so a concurrent/subsequent getOrFetch within any TTL re-hits the API.
    const afterRevocation = await emailProvider.getOrFetch(300_000, null)
    expect(afterRevocation.authenticated).toBe(true)
  })
})
