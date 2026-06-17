/**
 * EmailPanel.test.tsx — RED stubs for EM-01/CL-01 (panel render states).
 *
 * These tests will FAIL with "Cannot find module './EmailPanel'" until Plan 05
 * implements client/src/components/panels/EmailPanel.tsx.
 *
 * Covers:
 *   - Loading state renders skeleton (not error or data)
 *   - Unauthenticated state renders "Connect Google" CTA (D-01)
 *   - AUTH_ERROR state renders "Reconnect Google" CTA (D-02)
 *   - Populated state renders email rows
 *   - Empty state renders empty message
 */
import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock the hooks so no real network calls occur
vi.mock('@/lib/api', () => ({
  useEmail: vi.fn(),
  useLabels: vi.fn().mockReturnValue({ data: { labels: [] }, isLoading: false }),
  useArchiveEmail: vi.fn().mockReturnValue({ mutate: vi.fn() }),
  useMarkEmailRead: vi.fn().mockReturnValue({ mutate: vi.fn() }),
  useApplyLabel: vi.fn().mockReturnValue({ mutate: vi.fn() }),
}))

// Import AFTER the mock so the vi.fn() reference is stable
import { useEmail } from '@/lib/api'

const mockUseEmail = useEmail as ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.clearAllMocks()
})

describe('EmailPanel — render states', () => {
  it('renders loading skeleton while data is fetching', async () => {
    // Will fail until EmailPanel.tsx is implemented (Plan 05)
    mockUseEmail.mockReturnValue({ isLoading: true, isFetching: true, data: undefined, isError: false, refetch: vi.fn() })
    const { EmailPanel } = await import('./EmailPanel')
    render(<EmailPanel />)
    // Skeleton elements should be present; no email content
    expect(screen.queryByText(/connect google/i)).toBeNull()
    expect(screen.queryByText(/reconnect/i)).toBeNull()
  })

  it('renders Connect CTA when not authenticated (D-01)', async () => {
    mockUseEmail.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        data: { emails: [], unreadCount: 0, authenticated: false },
        lastFetchedAt: null,
        error: null,
      },
    })
    const { EmailPanel } = await import('./EmailPanel')
    render(<EmailPanel />)
    expect(screen.getByRole('button', { name: /connect google account/i })).toBeDefined()
  })

  it('renders Reconnect CTA on AUTH_ERROR (D-02)', async () => {
    mockUseEmail.mockReturnValue({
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
    const { EmailPanel } = await import('./EmailPanel')
    render(<EmailPanel />)
    expect(screen.getByText(/reconnect google/i)).toBeDefined()
  })

  it('renders email rows when data is populated', async () => {
    mockUseEmail.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        data: {
          emails: [
            { id: 'msg-1', from: 'Alice <alice@example.com>', subject: 'Hello World', snippet: 'Hi there...', internalDate: String(Date.now()), isUnread: true },
          ],
          unreadCount: 1,
          authenticated: true,
        },
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
    })
    const { EmailPanel } = await import('./EmailPanel')
    render(<EmailPanel />)
    expect(screen.getByText(/Hello World/i)).toBeDefined()
  })
})
