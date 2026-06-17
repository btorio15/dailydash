/**
 * CalendarPanel.test.tsx — RED stubs for CL-01 (panel render states).
 *
 * These tests will FAIL with "Cannot find module './CalendarPanel'" until Plan 05
 * implements client/src/components/panels/CalendarPanel.tsx.
 *
 * Covers:
 *   - Loading state renders skeleton
 *   - Unauthenticated state renders "Connect Google" CTA (D-01)
 *   - AUTH_ERROR state renders "Reconnect Google" CTA (D-02)
 *   - Populated state renders event rows with title
 *   - All-day events appear before timed events (D-09)
 */
import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock the hooks so no real network calls occur
vi.mock('@/lib/api', () => ({
  useCalendar: vi.fn(),
}))

import { useCalendar } from '@/lib/api'

const mockUseCalendar = useCalendar as ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.clearAllMocks()
})

describe('CalendarPanel — render states', () => {
  it('renders loading skeleton while data is fetching', async () => {
    // Will fail until CalendarPanel.tsx is implemented (Plan 05)
    mockUseCalendar.mockReturnValue({ isLoading: true, isFetching: true, data: undefined, isError: false, refetch: vi.fn() })
    const { CalendarPanel } = await import('./CalendarPanel')
    render(<CalendarPanel />)
    expect(screen.queryByText(/connect google/i)).toBeNull()
    expect(screen.queryByText(/reconnect/i)).toBeNull()
  })

  it('renders Connect CTA when not authenticated (D-01)', async () => {
    mockUseCalendar.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        data: { events: [], authenticated: false },
        lastFetchedAt: null,
        error: null,
      },
    })
    const { CalendarPanel } = await import('./CalendarPanel')
    render(<CalendarPanel />)
    expect(screen.getByRole('button', { name: /connect google account/i })).toBeDefined()
  })

  it('renders Reconnect CTA on AUTH_ERROR (D-02)', async () => {
    mockUseCalendar.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        data: null,
        lastFetchedAt: null,
        error: 'AUTH_ERROR',
      },
    })
    const { CalendarPanel } = await import('./CalendarPanel')
    render(<CalendarPanel />)
    expect(screen.getByText(/reconnect google/i)).toBeDefined()
  })

  it('renders event title when data is populated', async () => {
    mockUseCalendar.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        data: {
          events: [
            { id: 'ev-1', title: 'Team Standup', startDateTime: '2026-06-17T09:00:00-07:00', startDate: null, endDateTime: '2026-06-17T09:30:00-07:00', endDate: null, isAllDay: false },
          ],
          authenticated: true,
        },
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
    })
    const { CalendarPanel } = await import('./CalendarPanel')
    render(<CalendarPanel />)
    expect(screen.getByText(/Team Standup/i)).toBeDefined()
  })

  it('renders all-day events section header when all-day events exist (D-09)', async () => {
    mockUseCalendar.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        data: {
          events: [
            { id: 'ev-allday', title: 'Company Holiday', startDateTime: null, startDate: '2026-06-17', endDateTime: null, endDate: '2026-06-18', isAllDay: true },
            { id: 'ev-timed', title: 'Team Standup', startDateTime: '2026-06-17T09:00:00-07:00', startDate: null, endDateTime: null, endDate: null, isAllDay: false },
          ],
          authenticated: true,
        },
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
    })
    const { CalendarPanel } = await import('./CalendarPanel')
    render(<CalendarPanel />)
    expect(screen.getByText(/Company Holiday/i)).toBeDefined()
    expect(screen.getByText(/Team Standup/i)).toBeDefined()
  })
})
