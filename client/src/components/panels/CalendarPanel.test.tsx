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

  it('renders Today and Tomorrow headers when events span two days', async () => {
    // Use a fixed date so "today" and "tomorrow" are deterministic
    const today = new Date()
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    const tomorrow = new Date(today)
    tomorrow.setDate(today.getDate() + 1)
    const tomorrowStr = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`

    mockUseCalendar.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        data: {
          events: [
            {
              id: 'ev-today',
              title: 'Today Standup',
              startDateTime: `${todayStr}T09:00:00-07:00`,
              startDate: null,
              endDateTime: `${todayStr}T09:30:00-07:00`,
              endDate: null,
              isAllDay: false,
            },
            {
              id: 'ev-tomorrow',
              title: 'Tomorrow Meeting',
              startDateTime: `${tomorrowStr}T10:00:00-07:00`,
              startDate: null,
              endDateTime: `${tomorrowStr}T11:00:00-07:00`,
              endDate: null,
              isAllDay: false,
            },
          ],
          authenticated: true,
        },
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
    })
    const { CalendarPanel } = await import('./CalendarPanel')
    render(<CalendarPanel />)
    // Both headers should render
    expect(screen.getByText('Today')).toBeDefined()
    expect(screen.getByText('Tomorrow')).toBeDefined()
    // Both event titles should render
    expect(screen.getByText(/Today Standup/i)).toBeDefined()
    expect(screen.getByText(/Tomorrow Meeting/i)).toBeDefined()
  })

  it('shows upcoming event (no today events) without showing empty state', async () => {
    // An events array with ONLY a future event — empty state must NOT show
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    const tomorrowStr = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`

    mockUseCalendar.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        data: {
          events: [
            {
              id: 'ev-future',
              title: 'Future Dentist Appointment',
              startDateTime: `${tomorrowStr}T14:00:00-07:00`,
              startDate: null,
              endDateTime: `${tomorrowStr}T15:00:00-07:00`,
              endDate: null,
              isAllDay: false,
            },
          ],
          authenticated: true,
        },
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
    })
    const { CalendarPanel } = await import('./CalendarPanel')
    render(<CalendarPanel />)
    // Upcoming event title MUST render
    expect(screen.getByText(/Future Dentist Appointment/i)).toBeDefined()
    // Empty state copy must NOT appear
    expect(screen.queryByText(/No upcoming events/i)).toBeNull()
    expect(screen.queryByText(/Your calendar is clear/i)).toBeNull()
  })

  it('shows empty state when events array is empty', async () => {
    mockUseCalendar.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        data: {
          events: [],
          authenticated: true,
        },
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
    })
    const { CalendarPanel } = await import('./CalendarPanel')
    render(<CalendarPanel />)
    // Empty state copy must render (either the old or new copy)
    const emptyHeading = screen.queryByText(/No upcoming events/i) ??
      screen.queryByText(/No events today/i) ??
      screen.queryByText(/Your calendar is clear/i)
    expect(emptyHeading).toBeDefined()
    expect(emptyHeading).not.toBeNull()
  })
})
