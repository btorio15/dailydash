/**
 * Wave 0 unit tests for client/src/lib/format.ts
 * Covers UX-02 formatting (formatLastUpdated) + digest formatting (formatDuration, formatRecoveryTime)
 * Per UI-SPEC § Digest Entry Format + § Copywriting Contract (D-11)
 */
import { describe, it, expect } from 'vitest'
import {
  formatDuration,
  formatDurationCompact,
  formatRecoveryTime,
  formatLastUpdated,
  formatRelativeTime,
} from './format'

describe('formatLastUpdated', () => {
  it('returns "Updated just now" when isoString is null', () => {
    expect(formatLastUpdated(null)).toBe('Updated just now')
  })

  it('returns "Updated just now" when timestamp is less than 60 seconds in the past', () => {
    const recent = new Date(Date.now() - 30_000).toISOString()
    expect(formatLastUpdated(recent)).toBe('Updated just now')
  })

  it('returns "Updated just now" when timestamp is exactly 59 seconds in the past', () => {
    const recent = new Date(Date.now() - 59_000).toISOString()
    expect(formatLastUpdated(recent)).toBe('Updated just now')
  })

  it('returns "Updated 2m ago" when timestamp is 2 minutes (120s) in the past', () => {
    const twoMinutesAgo = new Date(Date.now() - 120_000).toISOString()
    expect(formatLastUpdated(twoMinutesAgo)).toBe('Updated 2m ago')
  })

  it('returns "Updated 5m ago" when timestamp is 5 minutes in the past', () => {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60_000).toISOString()
    expect(formatLastUpdated(fiveMinutesAgo)).toBe('Updated 5m ago')
  })

  it('returns "Updated 1m ago" when timestamp is exactly 60 seconds in the past', () => {
    const oneMinuteAgo = new Date(Date.now() - 60_000).toISOString()
    expect(formatLastUpdated(oneMinuteAgo)).toBe('Updated 1m ago')
  })
})

describe('formatDuration', () => {
  it('formats under 60 minutes as "N min" — 22 min example', () => {
    expect(formatDuration(22 * 60)).toBe('22 min')
  })

  it('formats under 60 minutes as "N min" — 5 min example', () => {
    expect(formatDuration(5 * 60)).toBe('5 min')
  })

  it('formats 60+ minutes as "Nh Nm" — 1h 12m example (72 min)', () => {
    expect(formatDuration(72 * 60)).toBe('1h 12m')
  })

  it('formats whole hours as "Nh 0m" — 2h 0m example (120 min)', () => {
    expect(formatDuration(120 * 60)).toBe('2h 0m')
  })

  it('formats exactly 60 minutes as "1h 0m"', () => {
    expect(formatDuration(60 * 60)).toBe('1h 0m')
  })
})

describe('formatDurationCompact', () => {
  it('formats under 60 minutes as compact "Nm" — 4m example', () => {
    expect(formatDurationCompact(4 * 60)).toBe('4m')
  })

  it('formats under 60 minutes as compact "Nm" — 22m example', () => {
    expect(formatDurationCompact(22 * 60)).toBe('22m')
  })

  it('formats 60+ minutes as "Nh Nm" — 1h 30m example (90 min)', () => {
    expect(formatDurationCompact(90 * 60)).toBe('1h 30m')
  })

  it('formats whole hours as "Nh 0m" — 2h 0m example (120 min)', () => {
    expect(formatDurationCompact(120 * 60)).toBe('2h 0m')
  })

  it('formats exactly 60 minutes as "1h 0m"', () => {
    expect(formatDurationCompact(60 * 60)).toBe('1h 0m')
  })
})

describe('formatRelativeTime', () => {
  it('returns "just now" when isoString is null', () => {
    expect(formatRelativeTime(null)).toBe('just now')
  })

  it('returns "just now" when timestamp is less than 60 seconds in the past', () => {
    const recent = new Date(Date.now() - 30_000).toISOString()
    expect(formatRelativeTime(recent)).toBe('just now')
  })

  it('returns "Nm ago" (no "Updated" prefix) for sub-hour timestamps', () => {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60_000).toISOString()
    expect(formatRelativeTime(fiveMinutesAgo)).toBe('5m ago')
  })

  it('returns "Nh ago" for timestamps between 1 and 24 hours', () => {
    const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60_000).toISOString()
    expect(formatRelativeTime(threeHoursAgo)).toBe('3h ago')
  })

  it('returns "1h ago" at exactly 60 minutes', () => {
    const oneHourAgo = new Date(Date.now() - 60 * 60_000).toISOString()
    expect(formatRelativeTime(oneHourAgo)).toBe('1h ago')
  })

  it('returns "Nd ago" for timestamps 24 hours or older', () => {
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60_000).toISOString()
    expect(formatRelativeTime(twoDaysAgo)).toBe('2d ago')
  })

  it('returns "1d ago" at exactly 24 hours', () => {
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60_000).toISOString()
    expect(formatRelativeTime(oneDayAgo)).toBe('1d ago')
  })
})

describe('formatRecoveryTime', () => {
  it('formats a time with minutes as "H:MMa" — 7:34a example', () => {
    // Construct a Date at 7:34 AM local time
    const d = new Date()
    d.setHours(7, 34, 0, 0)
    const unixSeconds = Math.floor(d.getTime() / 1000)
    expect(formatRecoveryTime(unixSeconds)).toBe('7:34a')
  })

  it('formats an on-the-hour time without ":00" — 11a example', () => {
    // Construct a Date at 11:00 AM local time
    const d = new Date()
    d.setHours(11, 0, 0, 0)
    const unixSeconds = Math.floor(d.getTime() / 1000)
    expect(formatRecoveryTime(unixSeconds)).toBe('11a')
  })

  it('formats a PM time without leading zero — 2p example (2:00 PM)', () => {
    // Construct a Date at 2:00 PM local time
    const d = new Date()
    d.setHours(14, 0, 0, 0)
    const unixSeconds = Math.floor(d.getTime() / 1000)
    expect(formatRecoveryTime(unixSeconds)).toBe('2p')
  })

  it('formats midnight (12:00 AM) as "12a"', () => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    const unixSeconds = Math.floor(d.getTime() / 1000)
    expect(formatRecoveryTime(unixSeconds)).toBe('12a')
  })

  it('formats noon (12:00 PM) as "12p"', () => {
    const d = new Date()
    d.setHours(12, 0, 0, 0)
    const unixSeconds = Math.floor(d.getTime() / 1000)
    expect(formatRecoveryTime(unixSeconds)).toBe('12p')
  })

  it('formats a PM time with minutes — 2:15p example', () => {
    const d = new Date()
    d.setHours(14, 15, 0, 0)
    const unixSeconds = Math.floor(d.getTime() / 1000)
    expect(formatRecoveryTime(unixSeconds)).toBe('2:15p')
  })
})
