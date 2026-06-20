/**
 * TodaysDestinationPanel component tests — Plan 06-02
 *
 * Tests all 6 panel states per 06-VALIDATION.md and 06-UI-SPEC.md:
 *   TRV-04: empty state (data===null, error===null) + error state (error non-null / isError)
 *   TRV-02: text-only card (imageAvailable:false, no <img>); hero postcard (imageAvailable:true, <img> present)
 *   State 1: loading skeleton (.shimmer present)
 *
 * Strategy: vi.mock('@/lib/api') to control useDestination return value per test.
 * No real network calls. No QueryProvider needed (hook is mocked entirely).
 */
import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { TodaysDestinationPanel } from './TodaysDestinationPanel'
import type { DestinationData } from '@/lib/api'

// Mock the entire @/lib/api module so only useDestination is controlled per test
vi.mock('@/lib/api', () => ({
  useDestination: vi.fn(),
}))

// Import AFTER the mock is declared so the vi.fn() reference is stable
import { useDestination } from '@/lib/api'

const mockUseDestination = useDestination as ReturnType<typeof vi.fn>

let refetchSpy: ReturnType<typeof vi.fn>

beforeEach(() => {
  refetchSpy = vi.fn()
  vi.clearAllMocks()
})

// Fixture: minimal DestinationData
function makeDestination(overrides: Partial<DestinationData> = {}): DestinationData {
  return {
    city: 'Valletta',
    country: 'Malta',
    hook: 'A walled city of baroque cathedrals and clifftop coffee culture.',
    imageAvailable: true,
    slug: 'valletta-malta',
    ...overrides,
  }
}

// Fixture: minimal DestinationPanelResponse
function makeResponse(overrides: Partial<{
  data: DestinationData | null
  lastFetchedAt: string | null
  error: string | null
}> = {}) {
  return {
    data: makeDestination(),
    lastFetchedAt: new Date().toISOString(),
    error: null,
    ...overrides,
  }
}

describe('TodaysDestinationPanel', () => {
  describe('State 4 — empty state (TRV-04)', () => {
    it('renders empty state when data is null and error is null', () => {
      mockUseDestination.mockReturnValue({
        data: makeResponse({ data: null, error: null }),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<TodaysDestinationPanel />)

      // Panel shell header always present
      expect(screen.getByRole('heading', { name: /today's destination/i })).toBeInTheDocument()
      // Empty state copy per UI-SPEC copywriting contract
      expect(screen.getByText("Today's pick is brewing")).toBeInTheDocument()
      expect(
        screen.getByText(/The overnight agent hasn't dropped a destination yet/),
      ).toBeInTheDocument()
    })
  })

  describe('State 3 — error state (TRV-04)', () => {
    it('renders error state when isError is true', () => {
      mockUseDestination.mockReturnValue({
        data: undefined,
        isLoading: false,
        isFetching: false,
        isError: true,
        error: new Error('fetch failed'),
        refetch: refetchSpy,
      })

      render(<TodaysDestinationPanel />)

      expect(screen.getByText('Could not load destination')).toBeInTheDocument()
      expect(screen.getByText('Check your vault config, then retry.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /retry connection/i })).toBeInTheDocument()
    })

    it('renders error state when resp.error is set (envelope error field)', () => {
      mockUseDestination.mockReturnValue({
        data: makeResponse({ data: null, error: 'Vault path not configured' }),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      render(<TodaysDestinationPanel />)

      expect(screen.getByText('Could not load destination')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /retry connection/i })).toBeInTheDocument()
    })
  })

  describe('State 6 — text-only card (TRV-02)', () => {
    it('renders city + hook text and NO <img> when imageAvailable is false', () => {
      mockUseDestination.mockReturnValue({
        data: makeResponse({ data: makeDestination({ imageAvailable: false }) }),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      const { container } = render(<TodaysDestinationPanel />)

      // City and hook text present
      expect(screen.getByText('Valletta')).toBeInTheDocument()
      expect(
        screen.getByText(/A walled city of baroque cathedrals/),
      ).toBeInTheDocument()
      // No <img> in the DOM (TRV-02: text-only, no broken image)
      expect(container.querySelector('img')).toBeNull()
    })
  })

  describe('State 5 — hero postcard (TRV-01, TRV-02)', () => {
    it('renders <img> with correct src and alt when imageAvailable is true', () => {
      mockUseDestination.mockReturnValue({
        data: makeResponse({ data: makeDestination({ imageAvailable: true }) }),
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      const { container } = render(<TodaysDestinationPanel />)

      const img = container.querySelector('img')
      expect(img).not.toBeNull()
      expect(img?.getAttribute('src')).toBe('/api/destination/image')
      expect(img?.getAttribute('alt')).toContain('Valletta')
      expect(img?.getAttribute('alt')).toContain('Malta')
      // City and hook text also present in the overlay
      expect(screen.getByText('Valletta')).toBeInTheDocument()
      expect(
        screen.getByText(/A walled city of baroque cathedrals/),
      ).toBeInTheDocument()
    })
  })

  describe('State 1 — loading skeleton', () => {
    it('renders a .shimmer element during initial load', () => {
      mockUseDestination.mockReturnValue({
        data: undefined,
        isLoading: true,
        isFetching: true,
        isError: false,
        error: null,
        refetch: refetchSpy,
      })

      const { container } = render(<TodaysDestinationPanel />)

      // PanelShell header still present
      expect(screen.getByRole('heading', { name: /today's destination/i })).toBeInTheDocument()
      // Shimmer skeleton element present
      expect(container.querySelector('.shimmer')).not.toBeNull()
    })
  })
})
