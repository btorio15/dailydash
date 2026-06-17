/**
 * AgentsPanel component tests — Plan 03-03
 *
 * Tests UX-01 (panel states: loading / error / empty / populated),
 * AG-01 (job rows with badge text and name),
 * AG-03 (unreadable job row with UNREADABLE badge),
 * and UX-03 (manual refresh triggers refetch).
 *
 * Strategy: vi.mock('@/lib/api') to control what useAgents returns.
 * No real network calls. No QueryProvider needed (hook is mocked entirely).
 */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { AgentsPanel } from './AgentsPanel'
import type { AgentJob } from '@/lib/api'

// Mock the useAgents hook so we can control its return value per test
vi.mock('@/lib/api', () => ({
  useAgents: vi.fn(),
}))

// Import AFTER the mock is declared so the vi.fn() reference is stable
import { useAgents } from '@/lib/api'

const mockUseAgents = useAgents as ReturnType<typeof vi.fn>

// Default refetch spy re-used across tests
let refetchSpy: ReturnType<typeof vi.fn>

beforeEach(() => {
  refetchSpy = vi.fn()
  vi.clearAllMocks()
})

// Helper: shape a minimal AgentsPanelResponse for the "populated" case
function makePopulatedResponse(jobs: AgentJob[] = [
  {
    id: 'abc123',
    state: 'running',
    name: 'my-project',
    intent: '/gsd new feature',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    pinned: false,
  },
]) {
  return {
    data: { jobs, configured: true as const },
    lastFetchedAt: new Date().toISOString(),
    error: null,
  }
}

describe('AgentsPanel', () => {
  describe('UX-01 — panel states', () => {
    it('renders a skeleton when isLoading is true (no data yet)', () => {
      mockUseAgents.mockReturnValue({
        data: undefined,
        isLoading: true,
        isFetching: true,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<AgentsPanel />)

      // The AGENTS heading must still render (PanelShell is never unmounted)
      expect(screen.getByRole('heading', { name: /agents/i })).toBeInTheDocument()
      // The live job list must NOT be visible during loading
      expect(screen.queryByText(/jobs/i)).not.toBeInTheDocument()
    })

    it('renders the error block when isError is true', () => {
      mockUseAgents.mockReturnValue({
        data: undefined,
        isLoading: false,
        isFetching: false,
        isError: true,
        error: new Error('Network error'),
        refetch: refetchSpy,
      })

      render(<AgentsPanel />)

      // Locked copy per UI-SPEC
      expect(screen.getByText('Could not load AGENTS')).toBeInTheDocument()
      expect(screen.getByText('Check the backend is running, then retry.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /retry connection/i })).toBeInTheDocument()
    })

    it('renders error block when resp.error is set (envelope error)', () => {
      mockUseAgents.mockReturnValue({
        data: { data: null, lastFetchedAt: null, error: 'Jobs dir not found' },
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<AgentsPanel />)

      expect(screen.getByText('Could not load AGENTS')).toBeInTheDocument()
    })

    it('renders the empty state when jobs array is empty', () => {
      mockUseAgents.mockReturnValue({
        data: makePopulatedResponse([]),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<AgentsPanel />)

      // Empty state locked copy
      expect(screen.getByText('No active jobs')).toBeInTheDocument()
      expect(screen.getByText(/jobs from ~\/.claude\/jobs\//i)).toBeInTheDocument()
    })

    it('renders job rows in the populated state (AG-01)', () => {
      mockUseAgents.mockReturnValue({
        data: makePopulatedResponse(),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<AgentsPanel />)

      // Job name should appear
      expect(screen.getByText('my-project')).toBeInTheDocument()
      // Running badge should appear
      expect(screen.getByText('RUNNING')).toBeInTheDocument()
    })

    it('renders UNREADABLE badge for unreadable jobs (AG-03)', () => {
      const unreadableJob: AgentJob = {
        id: 'feb954c3-9a1b-4d2e-8f70-1c2d3e4f5a6b',
        state: 'unreadable',
        name: null,
        intent: null,
        createdAt: null,
        updatedAt: null,
        pinned: false,
      }

      mockUseAgents.mockReturnValue({
        data: makePopulatedResponse([unreadableJob]),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<AgentsPanel />)

      // UNREADABLE badge should appear
      expect(screen.getByText('UNREADABLE')).toBeInTheDocument()
      // Visible label stays 8-char truncated
      expect(screen.getByText('feb954c3')).toBeInTheDocument()
      // aria-label carries the FULL job ID (finding F6) so screen-reader users
      // can identify the specific job, not a truncated prefix.
      expect(
        screen.getByLabelText('Job feb954c3-9a1b-4d2e-8f70-1c2d3e4f5a6b, state: unreadable'),
      ).toBeInTheDocument()
    })
  })

  describe('UX-03 — manual refresh', () => {
    it('calls refetch() when the header refresh button is clicked', async () => {
      mockUseAgents.mockReturnValue({
        data: makePopulatedResponse(),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      const user = userEvent.setup()
      render(<AgentsPanel />)

      const refreshBtn = screen.getByRole('button', { name: /refresh agents/i })
      await user.click(refreshBtn)

      expect(refetchSpy).toHaveBeenCalledTimes(1)
    })
  })
})
