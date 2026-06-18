/**
 * WeatherPanel.test.tsx — RED stubs for WX-01, WX-02.
 *
 * Tests will FAIL until WeatherPanel.tsx is implemented.
 *
 * Covers:
 *   WX-01: Renders current temp, condition icon + label, no hardcoded-city fallback
 *   WX-02: Renders today's high and low
 *   D-01:  Hourly strip renders at least one entry when data is populated
 *   D-05:  Error state with "Could not load WEATHER" + "Retry Connection"
 *   Loading state: renders skeleton, no temp text
 */
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock the hooks so no real network calls occur
vi.mock('@/lib/api', () => ({
  useWeather: vi.fn(),
}))

import { useWeather } from '@/lib/api'

const mockUseWeather = useWeather as ReturnType<typeof vi.fn>

/** Minimal WeatherData for populated state — includes new fields */
const MOCK_WEATHER_DATA = {
  current: { temp: 63.2, code: 1, feelsLike: 61.0, humidity: 72, wind: 8.5 },
  daily: { tempMax: 72.4, tempMin: 54.2, code: 1, precipProb: 20 },
  hourly: [
    { time: '2026-06-17T10:00', temp: 63.0, code: 1 },
    { time: '2026-06-17T11:00', temp: 65.0, code: 1 },
    { time: '2026-06-17T12:00', temp: 67.0, code: 3 },
  ],
  location: 'Mountain View, California',
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('WeatherPanel — render states', () => {
  it('renders loading skeleton while data is fetching (no temp text)', async () => {
    mockUseWeather.mockReturnValue({
      isLoading: true,
      isFetching: true,
      isError: false,
      data: undefined,
      refetch: vi.fn(),
    })
    const { WeatherPanel } = await import('./WeatherPanel')
    render(<WeatherPanel />)
    // No temperature text rendered during loading
    expect(screen.queryByText(/63°/)).toBeNull()
    expect(screen.queryByText(/°/)).toBeNull()
  })

  it('renders current temp with ° when data is populated (WX-01)', async () => {
    mockUseWeather.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      data: {
        data: MOCK_WEATHER_DATA,
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
      refetch: vi.fn(),
    })
    const { WeatherPanel } = await import('./WeatherPanel')
    render(<WeatherPanel />)
    // Temperature rendered as Math.round(63.2)° = "63°" — may appear multiple times (hourly)
    const tempElements = screen.getAllByText(/63°/)
    expect(tempElements.length).toBeGreaterThan(0)
  })

  it('renders condition label when data is populated (WX-01)', async () => {
    mockUseWeather.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      data: {
        data: MOCK_WEATHER_DATA,
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
      refetch: vi.fn(),
    })
    const { WeatherPanel } = await import('./WeatherPanel')
    render(<WeatherPanel />)
    // WMO code 1 → 'Mainly clear'
    expect(screen.getByText(/Mainly clear/i)).toBeDefined()
  })

  it('renders today high and low temperatures (WX-02)', async () => {
    mockUseWeather.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      data: {
        data: MOCK_WEATHER_DATA,
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
      refetch: vi.fn(),
    })
    const { WeatherPanel } = await import('./WeatherPanel')
    render(<WeatherPanel />)
    // High and low should appear (72° and 54°)
    expect(screen.getByText(/72°/)).toBeDefined()
    expect(screen.getByText(/54°/)).toBeDefined()
  })

  it('renders a live clock time when data is populated', async () => {
    mockUseWeather.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      data: {
        data: MOCK_WEATHER_DATA,
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
      refetch: vi.fn(),
    })
    const { WeatherPanel } = await import('./WeatherPanel')
    render(<WeatherPanel />)
    // Big clock renders a H:MM time string (e.g. "3:45 PM")
    expect(screen.getByText(/\d{1,2}:\d{2}/)).toBeDefined()
  })

  it('shows "Clear weather" outlook when no precipitation in the next 12h', async () => {
    // MOCK_WEATHER_DATA hourly codes are 1/1/3 (clear/clear/overcast) — no rain
    mockUseWeather.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      data: {
        data: MOCK_WEATHER_DATA,
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
      refetch: vi.fn(),
    })
    const { WeatherPanel } = await import('./WeatherPanel')
    render(<WeatherPanel />)
    expect(screen.getByText(/Clear weather/i)).toBeDefined()
  })

  it('shows a Rain outlook with start/end times when rain is in the next 12h', async () => {
    const rainy = {
      ...MOCK_WEATHER_DATA,
      hourly: [
        { time: '2026-06-18T13:00', temp: 64, code: 1 },  // clear
        { time: '2026-06-18T14:00', temp: 63, code: 1 },  // clear
        { time: '2026-06-18T15:00', temp: 60, code: 63 }, // rain starts (3 PM)
        { time: '2026-06-18T16:00', temp: 59, code: 65 }, // rain
        { time: '2026-06-18T17:00', temp: 61, code: 1 },  // dry — ends (5 PM)
      ],
    }
    mockUseWeather.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      data: {
        data: rainy,
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
      refetch: vi.fn(),
    })
    const { WeatherPanel } = await import('./WeatherPanel')
    render(<WeatherPanel />)
    expect(screen.getByText(/^Rain$/i)).toBeDefined()
    expect(screen.getByText(/Starting 3 PM/i)).toBeDefined()
    expect(screen.getByText(/ending 5 PM/i)).toBeDefined()
  })

  it('labels a thunderstorm outlook as "Storms"', async () => {
    const stormy = {
      ...MOCK_WEATHER_DATA,
      hourly: [
        { time: '2026-06-18T13:00', temp: 64, code: 1 },
        { time: '2026-06-18T14:00', temp: 70, code: 95 }, // thunderstorm
      ],
    }
    mockUseWeather.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      data: {
        data: stormy,
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
      refetch: vi.fn(),
    })
    const { WeatherPanel } = await import('./WeatherPanel')
    render(<WeatherPanel />)
    expect(screen.getByText(/Storms/i)).toBeDefined()
  })

  it('renders location label when location is set', async () => {
    mockUseWeather.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      data: {
        data: MOCK_WEATHER_DATA,
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
      refetch: vi.fn(),
    })
    const { WeatherPanel } = await import('./WeatherPanel')
    render(<WeatherPanel />)
    expect(screen.getByText(/Mountain View, California/i)).toBeDefined()
  })

  it('omits location label when location is null', async () => {
    mockUseWeather.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      data: {
        data: { ...MOCK_WEATHER_DATA, location: null },
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
      refetch: vi.fn(),
    })
    const { WeatherPanel } = await import('./WeatherPanel')
    render(<WeatherPanel />)
    expect(screen.queryByText(/Mountain View/)).toBeNull()
  })

  it('renders error block with "Could not load WEATHER" heading on isError (D-05)', async () => {
    mockUseWeather.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: true,
      data: undefined,
      refetch: vi.fn(),
    })
    const { WeatherPanel } = await import('./WeatherPanel')
    render(<WeatherPanel />)
    expect(screen.getByText(/Could not load WEATHER/i)).toBeDefined()
    expect(screen.getByRole('button', { name: /Retry Connection/i })).toBeDefined()
  })

  it('renders error block when data.error is set (D-05)', async () => {
    mockUseWeather.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      data: {
        data: null,
        lastFetchedAt: null,
        error: 'Geo-IP lookup failed',
      },
      refetch: vi.fn(),
    })
    const { WeatherPanel } = await import('./WeatherPanel')
    render(<WeatherPanel />)
    expect(screen.getByText(/Could not load WEATHER/i)).toBeDefined()
    expect(screen.getByRole('button', { name: /Retry Connection/i })).toBeDefined()
  })

  it('calls refetch when Retry Connection is clicked (D-05)', async () => {
    const mockRefetch = vi.fn()
    mockUseWeather.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: true,
      data: undefined,
      refetch: mockRefetch,
    })
    const { WeatherPanel } = await import('./WeatherPanel')
    render(<WeatherPanel />)
    const retryButton = screen.getByRole('button', { name: /Retry Connection/i })
    fireEvent.click(retryButton)
    expect(mockRefetch).toHaveBeenCalled()
  })
})
