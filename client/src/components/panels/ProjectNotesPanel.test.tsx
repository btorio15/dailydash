/**
 * ProjectNotesPanel component tests — Plan 03-04
 *
 * Tests UX-01 (panel states: loading / error / empty / populated),
 * NT-01 (project block with name, status line, No status degrade, milestone prefix),
 * NT-02 (first 3 unchecked TODOs, No TODOs degrade),
 * and UX-03 (manual refresh triggers refetch).
 *
 * Strategy: vi.mock('@/lib/api') to control what useNotes returns.
 * No real network calls. No QueryProvider needed (hook is mocked entirely).
 */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ProjectNotesPanel } from './ProjectNotesPanel'
import type { NoteProject } from '@/lib/api'

// Mock the useNotes hook so we can control its return value per test
vi.mock('@/lib/api', () => ({
  useNotes: vi.fn(),
}))

// Import AFTER the mock is declared so the vi.fn() reference is stable
import { useNotes } from '@/lib/api'

const mockUseNotes = useNotes as ReturnType<typeof vi.fn>

// Default refetch spy re-used across tests
let refetchSpy: ReturnType<typeof vi.fn>

beforeEach(() => {
  refetchSpy = vi.fn()
  vi.clearAllMocks()
})

// Helper: shape a minimal NoteProject fixture
function makeProject(overrides: Partial<NoteProject> = {}): NoteProject {
  return {
    projectDir: '/projects/my-project',
    name: 'my-project',
    status: 'executing',
    phase: 3,
    milestone_name: null,
    last_activity: new Date().toISOString(),
    todos: ['Set up OAuth', 'Test token flow', 'Add weather panel'],
    stateAvailable: true,
    todosAvailable: true,
    ...overrides,
  }
}

// Helper: shape a minimal NotesPanelResponse for the "populated" case
function makePopulatedResponse(projects: NoteProject[] = [makeProject()]) {
  return {
    data: { projects },
    lastFetchedAt: new Date().toISOString(),
    error: null,
  }
}

describe('ProjectNotesPanel', () => {
  describe('UX-01 — panel states', () => {
    it('renders NotesSkeleton when isLoading is true (no data yet)', () => {
      mockUseNotes.mockReturnValue({
        data: undefined,
        isLoading: true,
        isFetching: true,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<ProjectNotesPanel />)

      // The NOTES heading must still render (PanelShell is never unmounted)
      expect(screen.getByRole('heading', { name: /notes/i })).toBeInTheDocument()
      // The project list must NOT be visible during loading
      expect(screen.queryByRole('list')).not.toBeInTheDocument()
    })

    it('renders error block when isError is true', () => {
      mockUseNotes.mockReturnValue({
        data: undefined,
        isLoading: false,
        isFetching: false,
        isError: true,
        error: new Error('Network error'),
        refetch: refetchSpy,
      })

      render(<ProjectNotesPanel />)

      // Locked copy per UI-SPEC
      expect(screen.getByText('Could not load NOTES')).toBeInTheDocument()
      expect(screen.getByText('Check the backend is running, then retry.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /retry connection/i })).toBeInTheDocument()
    })

    it('renders error block when resp.error is set (envelope error)', () => {
      mockUseNotes.mockReturnValue({
        data: { data: null, lastFetchedAt: null, error: 'Config not found' },
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<ProjectNotesPanel />)

      expect(screen.getByText('Could not load NOTES')).toBeInTheDocument()
    })

    it('renders the empty state when projects array is empty', () => {
      mockUseNotes.mockReturnValue({
        data: makePopulatedResponse([]),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<ProjectNotesPanel />)

      // Empty state locked copy per UI-SPEC
      expect(screen.getByText('No projects configured')).toBeInTheDocument()
      expect(screen.getByText('Add project paths to')).toBeInTheDocument()
      // Config path in code element
      expect(screen.getByText('~/.config/dailydash/config.json')).toBeInTheDocument()
    })

    it('renders project block in populated state (NT-01)', () => {
      mockUseNotes.mockReturnValue({
        data: makePopulatedResponse([makeProject({ name: 'dailydash', phase: 3, status: 'executing' })]),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<ProjectNotesPanel />)

      // Project name should appear
      expect(screen.getByText('dailydash')).toBeInTheDocument()
      // Status line contains phase and status (no milestone_name for this fixture)
      expect(screen.getByText(/Phase 3/)).toBeInTheDocument()
      expect(screen.getByText(/executing/)).toBeInTheDocument()
    })
  })

  describe('NT-01 — status line and graceful degrade', () => {
    it('renders "No status" for project with stateAvailable: false', () => {
      mockUseNotes.mockReturnValue({
        data: makePopulatedResponse([
          makeProject({ name: 'no-state-project', stateAvailable: false, status: null, phase: null }),
        ]),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<ProjectNotesPanel />)

      expect(screen.getByText('No status')).toBeInTheDocument()
    })

    it('prepends milestone_name to status line when non-null and not "milestone"', () => {
      mockUseNotes.mockReturnValue({
        data: makePopulatedResponse([
          makeProject({
            name: 'milestone-project',
            milestone_name: 'MVP Launch',
            phase: 2,
            status: 'planning',
          }),
        ]),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<ProjectNotesPanel />)

      // Should contain "MVP Launch / Phase 2" in the status line
      expect(screen.getByText(/MVP Launch/)).toBeInTheDocument()
    })

    it('does NOT prepend milestone_name when it is "milestone" (sentinel)', () => {
      mockUseNotes.mockReturnValue({
        data: makePopulatedResponse([
          makeProject({
            name: 'sentinel-project',
            milestone_name: 'milestone',  // server already filters this to null, but test the UI contract
            phase: 1,
            status: 'planning',
          }),
        ]),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<ProjectNotesPanel />)

      // Should NOT show "milestone /" prefix
      expect(screen.queryByText(/milestone \//)).not.toBeInTheDocument()
    })
  })

  describe('NT-02 — TODO items', () => {
    it('renders the first 3 unchecked TODOs as en-dash lines', () => {
      mockUseNotes.mockReturnValue({
        data: makePopulatedResponse([
          makeProject({
            todos: ['Set up OAuth', 'Test token flow', 'Add weather panel'],
            todosAvailable: true,
          }),
        ]),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<ProjectNotesPanel />)

      // Each TODO rendered with en-dash prefix
      expect(screen.getByText(/– Set up OAuth/)).toBeInTheDocument()
      expect(screen.getByText(/– Test token flow/)).toBeInTheDocument()
      expect(screen.getByText(/– Add weather panel/)).toBeInTheDocument()
    })

    it('renders "No TODOs" when todosAvailable is false', () => {
      mockUseNotes.mockReturnValue({
        data: makePopulatedResponse([
          makeProject({
            todos: [],
            todosAvailable: false,
          }),
        ]),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<ProjectNotesPanel />)

      expect(screen.getByText('No TODOs')).toBeInTheDocument()
    })

    it('renders "No TODOs" when todosAvailable is true but todos array is empty', () => {
      mockUseNotes.mockReturnValue({
        data: makePopulatedResponse([
          makeProject({
            todos: [],
            todosAvailable: true,  // file existed but had no unchecked items
          }),
        ]),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<ProjectNotesPanel />)

      expect(screen.getByText('No TODOs')).toBeInTheDocument()
    })
  })

  describe('UX-03 — manual refresh', () => {
    it('calls refetch() when the header refresh button is clicked', async () => {
      mockUseNotes.mockReturnValue({
        data: makePopulatedResponse(),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      const user = userEvent.setup()
      render(<ProjectNotesPanel />)

      const refreshBtn = screen.getByRole('button', { name: /refresh notes/i })
      await user.click(refreshBtn)

      expect(refetchSpy).toHaveBeenCalledTimes(1)
    })
  })
})
