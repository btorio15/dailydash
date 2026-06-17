/**
 * server/providers/calendar.test.ts — RED stubs for CL-01.
 *
 * These tests will FAIL with "Cannot find module './calendar.js'" until Plan 04
 * implements server/providers/calendar.ts.
 *
 * Covers:
 *   CL-01: Calendar provider filters declined events, separates all-day, time-ordered
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const MOCK_EVENTS = [
  // Timed event — accepted
  {
    id: 'event-1',
    summary: 'Team Standup',
    start: { dateTime: '2026-06-17T09:00:00-07:00' },
    end: { dateTime: '2026-06-17T09:30:00-07:00' },
    attendees: [{ self: true, responseStatus: 'accepted' }],
  },
  // Declined event — must be filtered out
  {
    id: 'event-2',
    summary: 'Declined Meeting',
    start: { dateTime: '2026-06-17T10:00:00-07:00' },
    end: { dateTime: '2026-06-17T11:00:00-07:00' },
    attendees: [{ self: true, responseStatus: 'declined' }],
  },
  // All-day event — must appear first (before timed events)
  {
    id: 'event-3',
    summary: 'All Day Event',
    start: { date: '2026-06-17' },
    end: { date: '2026-06-18' },
    attendees: [],
  },
  // Timed event — no attendees (organizer-only event)
  {
    id: 'event-4',
    summary: 'Solo Focused Work',
    start: { dateTime: '2026-06-17T14:00:00-07:00' },
    end: { dateTime: '2026-06-17T16:00:00-07:00' },
    attendees: [],
  },
]

vi.mock('googleapis', () => ({
  google: {
    auth: {
      OAuth2: vi.fn().mockImplementation(function (this: Record<string, unknown>) {
        this.setCredentials = vi.fn()
        this.on = vi.fn()
        this.generateAuthUrl = vi.fn().mockReturnValue('https://accounts.google.com/mock')
      }),
    },
    gmail: vi.fn(),
    calendar: vi.fn().mockReturnValue({
      events: {
        list: vi.fn().mockResolvedValue({
          data: { items: MOCK_EVENTS },
        }),
      },
    }),
  },
}))

vi.mock('@napi-rs/keyring', () => ({
  Entry: vi.fn().mockImplementation(function (this: Record<string, unknown>) {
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
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-calendar-test-'))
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

describe('CL-01: CalendarProvider.fetch()', () => {
  it('filters out declined events', async () => {
    // Will fail until server/providers/calendar.ts is implemented (Plan 04)
    const { calendarProvider } = await import('./calendar.js')
    const data = await calendarProvider.fetch()
    const eventTitles = data.events.map((e) => e.title)
    expect(eventTitles).not.toContain('Declined Meeting')
  })

  it('includes accepted and organizer-only events', async () => {
    const { calendarProvider } = await import('./calendar.js')
    const data = await calendarProvider.fetch()
    const eventTitles = data.events.map((e) => e.title)
    expect(eventTitles).toContain('Team Standup')
    expect(eventTitles).toContain('Solo Focused Work')
  })

  it('all-day events appear before timed events (pinned at top)', async () => {
    const { calendarProvider } = await import('./calendar.js')
    const data = await calendarProvider.fetch()
    const allDayIndex = data.events.findIndex((e) => e.isAllDay)
    const timedIndex = data.events.findIndex((e) => !e.isAllDay)
    // All-day must come first
    expect(allDayIndex).toBeLessThan(timedIndex)
  })

  it('all-day events have isAllDay: true', async () => {
    const { calendarProvider } = await import('./calendar.js')
    const data = await calendarProvider.fetch()
    const allDayEvent = data.events.find((e) => e.title === 'All Day Event')
    expect(allDayEvent?.isAllDay).toBe(true)
    expect(allDayEvent?.startDate).toBeDefined()
    expect(allDayEvent?.startDateTime).toBeNull()
  })

  it('returns authenticated: true when refresh token is present', async () => {
    const { calendarProvider } = await import('./calendar.js')
    const data = await calendarProvider.fetch()
    expect(data.authenticated).toBe(true)
  })
})

describe('WR-06: computeTodayWindow anchors the today window in a timezone', () => {
  it('falls back to server-local midnight-to-midnight when no timezone is configured', async () => {
    const { computeTodayWindow } = await import('./calendar.js')
    const now = new Date(2026, 5, 17, 13, 30) // local 1:30pm on 2026-06-17
    const { timeMin, timeMax, timeZone } = computeTodayWindow(now, undefined)
    expect(timeZone).toBeUndefined()
    // timeMin is local midnight of the same day, timeMax is local midnight next day.
    expect(new Date(timeMin).getTime()).toBe(new Date(2026, 5, 17).getTime())
    expect(new Date(timeMax).getTime()).toBe(new Date(2026, 5, 18).getTime())
  })

  it('computes a 24h window anchored to the given IANA timezone', async () => {
    const { computeTodayWindow } = await import('./calendar.js')
    // An instant that is 2026-06-17 in Los Angeles.
    const now = new Date('2026-06-17T19:00:00Z') // 12:00 PDT (UTC-7)
    const { timeMin, timeMax, timeZone } = computeTodayWindow(now, 'America/Los_Angeles')
    expect(timeZone).toBe('America/Los_Angeles')
    // PDT is UTC-7 in June.
    expect(timeMin).toBe('2026-06-17T00:00:00-07:00')
    expect(timeMax).toBe('2026-06-18T00:00:00-07:00')
    // Window is exactly 24 hours.
    expect(new Date(timeMax).getTime() - new Date(timeMin).getTime()).toBe(24 * 60 * 60 * 1000)
  })

  it('uses the calendar-local day, not the server-UTC day, near a day boundary', async () => {
    const { computeTodayWindow } = await import('./calendar.js')
    // 2026-06-17T03:00:00Z is still 2026-06-16 (8 PM) in Los Angeles.
    const now = new Date('2026-06-17T03:00:00Z')
    const { timeMin } = computeTodayWindow(now, 'America/Los_Angeles')
    expect(timeMin.startsWith('2026-06-16')).toBe(true)
  })
})

describe('WR-07: deterministic React key fallback for id-less events', () => {
  it('produces a stable (non-random) id for an event with no id, identical across refetches', async () => {
    const { google } = await import('googleapis')
    const { calendarProvider } = await import('./calendar.js')

    const idlessEvent = {
      // no `id` field — exercises the fallback
      summary: 'Holiday',
      start: { date: '2026-06-17' },
      end: { date: '2026-06-18' },
      attendees: [],
    }
    const listMock = vi.mocked(google.calendar).mock.results[0].value.events.list as ReturnType<
      typeof vi.fn
    >
    listMock.mockResolvedValue({ data: { items: [idlessEvent] } })

    const first = await calendarProvider.fetch()
    const second = await calendarProvider.fetch()

    const firstId = first.events[0].id
    const secondId = second.events[0].id

    // Must be deterministic: same id across two independent fetches (no Math.random()).
    expect(firstId).toBe(secondId)
    // And derived from stable event fields, not a random float.
    expect(firstId).toContain('Holiday')
    expect(firstId).not.toMatch(/\d\.\d{6,}/) // no Math.random()-style fractional value
  })
})
