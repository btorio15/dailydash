/**
 * UptimePanel component tests — Wave 0, Plan 02-05
 *
 * Tests UX-01 (independent panel states: loading / error / config / empty),
 * and UX-03 (manual refresh triggers refetch).
 *
 * Strategy: vi.mock('@/lib/api') to control what useUptime returns.
 * No real network calls. No QueryProvider needed (hook is mocked entirely).
 */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { UptimePanel } from './UptimePanel'

// Mock the useUptime hook so we can control its return value per test
vi.mock('@/lib/api', () => ({
  useUptime: vi.fn(),
}))

// Import AFTER the mock is declared so the vi.fn() reference is stable
import { useUptime } from '@/lib/api'

const mockUseUptime = useUptime as ReturnType<typeof vi.fn>

// Default refetch spy re-used across tests
let refetchSpy: ReturnType<typeof vi.fn>

beforeEach(() => {
  refetchSpy = vi.fn()
  vi.clearAllMocks()
})

// Helper: shape a minimal UptimePanelResponse for the "populated" case
function makePopulatedResponse(monitors = [
  { id: 1, friendly_name: 'marketing-site', url: 'https://example.com', status: 2, displayStatus: 'up' as const, uptimePercent: 99.9, downEvents: [] },
]) {
  return {
    data: {
      monitors,
      digest: [],
      lastOpenedAt: null,
    },
    lastFetchedAt: new Date().toISOString(),
    error: null,
  }
}

describe('UptimePanel', () => {
  describe('UX-01 — panel states', () => {
    it('renders a skeleton when isLoading is true (no data yet)', () => {
      mockUseUptime.mockReturnValue({
        data: undefined,
        isLoading: true,
        isFetching: true,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<UptimePanel />)

      // The UPTIME heading must still render (PanelShell is not unmounted)
      expect(screen.getByRole('heading', { name: /uptime/i })).toBeInTheDocument()
      // The live sections must NOT be visible during loading
      expect(screen.queryByText(/since last open/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/monitors/i)).not.toBeInTheDocument()
    })

    it('renders the error block when isError is true', () => {
      mockUseUptime.mockReturnValue({
        data: undefined,
        isLoading: false,
        isFetching: false,
        isError: true,
        error: new Error('Network error'),
        refetch: refetchSpy,
      })

      render(<UptimePanel />)

      // Locked copy per UI-SPEC
      expect(screen.getByText('Could not load UPTIME')).toBeInTheDocument()
      expect(screen.getByText('Check the backend is running, then retry.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /retry connection/i })).toBeInTheDocument()
    })

    it('renders error block when resp.error is set (envelope error)', () => {
      mockUseUptime.mockReturnValue({
        data: { data: null, lastFetchedAt: null, error: 'No API key' },
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      // envelope error → show error state
      render(<UptimePanel />)

      expect(screen.getByText('Could not load UPTIME')).toBeInTheDocument()
    })

    it('renders the config state when data.data is null and no lastFetchedAt (no API key)', () => {
      mockUseUptime.mockReturnValue({
        data: { data: null, lastFetchedAt: null, error: null },
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<UptimePanel />)

      // Config state locked copy
      expect(screen.getByText('No API key configured')).toBeInTheDocument()
      expect(screen.getByText(/add your uptimerobot key to/i)).toBeInTheDocument()
      expect(screen.getByText('~/.config/dailydash/secrets.json')).toBeInTheDocument()
    })

    it('renders the empty state when key is present but monitors array is empty', () => {
      mockUseUptime.mockReturnValue({
        data: {
          data: { monitors: [], digest: [], lastOpenedAt: null },
          lastFetchedAt: new Date().toISOString(),
          error: null,
        },
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<UptimePanel />)

      // Empty state locked copy
      expect(screen.getByText('No monitors found')).toBeInTheDocument()
      expect(screen.getByText(/add monitors in your uptimerobot account/i)).toBeInTheDocument()
    })

    it('renders the clean-state digest line when populated with no outages', () => {
      mockUseUptime.mockReturnValue({
        data: makePopulatedResponse(),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<UptimePanel />)

      // Locked clean-state copy — exact phrase (roadmap SC #2)
      expect(screen.getByText('No outages since you last opened dailydash')).toBeInTheDocument()
    })

    it('renders monitor rows in the populated state', () => {
      mockUseUptime.mockReturnValue({
        data: makePopulatedResponse(),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<UptimePanel />)

      // The monitor name should appear
      expect(screen.getByText('marketing-site')).toBeInTheDocument()
    })
  })

  describe('UX-03 — manual refresh', () => {
    it('calls refetch() when the header refresh button is clicked', async () => {
      mockUseUptime.mockReturnValue({
        data: makePopulatedResponse(),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      const user = userEvent.setup()
      render(<UptimePanel />)

      const refreshBtn = screen.getByRole('button', { name: /refresh uptime/i })
      await user.click(refreshBtn)

      expect(refetchSpy).toHaveBeenCalledTimes(1)
    })
  })
})
