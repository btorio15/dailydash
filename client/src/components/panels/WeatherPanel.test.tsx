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

  it('renders "Feels like" when data is populated', async () => {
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
    // feelsLike 61.0 → Math.round = 61
    expect(screen.getByText(/Feels like 61°/i)).toBeDefined()
  })

  it('renders humidity chip when data is populated', async () => {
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
    // humidity 72 → "72%"
    expect(screen.getByText(/72%/)).toBeDefined()
  })

  it('renders wind chip when data is populated', async () => {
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
    // wind 8.5 → Math.round = 9, label "9 mph"
    expect(screen.getByText(/9 mph/i)).toBeDefined()
  })

  it('renders precipitation chip when data is populated', async () => {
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
    // precipProb 20 → "20%"
    expect(screen.getByText(/20%/)).toBeDefined()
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

  it('renders at least one hourly strip entry when data is populated (D-01)', async () => {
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
    // Each hourly entry shows temp. At least one entry renders.
    // The hourly list should have temp values like "63°", "65°", "67°"
    expect(screen.getAllByText(/°/).length).toBeGreaterThan(1)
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
