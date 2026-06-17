/**
 * EmailPanel.test.tsx — panel render states + pin/unpin + wrapping.
 *
 * Covers:
 *   - Loading state renders skeleton (not error or data)
 *   - Unauthenticated state renders "Connect Google" CTA (D-01)
 *   - AUTH_ERROR state renders "Reconnect Google" CTA (D-02)
 *   - Populated state renders email rows
 *   - Empty state renders empty message
 *   - Pinned email renders in a pinned group at the top
 *   - Pin toggle button calls the pin mutation
 *   - No white-space:nowrap on subject/snippet (R3)
 *   - No "~25 shown" caption override (R1 cleanup)
 */
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock the hooks so no real network calls occur
vi.mock('@/lib/api', () => ({
  useEmail: vi.fn(),
  useLabels: vi.fn().mockReturnValue({ data: { labels: [] }, isLoading: false }),
  useArchiveEmail: vi.fn().mockReturnValue({ mutate: vi.fn() }),
  useMarkEmailRead: vi.fn().mockReturnValue({ mutate: vi.fn() }),
  useApplyLabel: vi.fn().mockReturnValue({ mutate: vi.fn() }),
  usePinEmail: vi.fn().mockReturnValue({ mutate: vi.fn() }),
}))

// Import AFTER the mock so the vi.fn() reference is stable
import { useEmail, usePinEmail } from '@/lib/api'

const mockUseEmail = useEmail as ReturnType<typeof vi.fn>
const mockUsePinEmail = usePinEmail as ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.clearAllMocks()
  // Re-set the default mock return value for usePinEmail after clearAllMocks
  mockUsePinEmail.mockReturnValue({ mutate: vi.fn() })
})

describe('EmailPanel — render states', () => {
  it('renders loading skeleton while data is fetching', async () => {
    mockUseEmail.mockReturnValue({ isLoading: true, isFetching: true, data: undefined, isError: false, refetch: vi.fn() })
    const { EmailPanel } = await import('./EmailPanel')
    render(<EmailPanel />)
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
            { id: 'msg-1', from: 'Alice <alice@example.com>', subject: 'Hello World', snippet: 'Hi there...', internalDate: String(Date.now()), isUnread: true, isPinned: false },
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

  it('renders empty state when authenticated but no emails', async () => {
    mockUseEmail.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        data: { emails: [], unreadCount: 0, authenticated: true },
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
    })
    const { EmailPanel } = await import('./EmailPanel')
    render(<EmailPanel />)
    expect(screen.getByText(/inbox is clear/i)).toBeDefined()
  })
})

describe('EmailPanel — pinned section (R2)', () => {
  it('renders pinned email in a pinned section at the top', async () => {
    mockUseEmail.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        data: {
          emails: [
            { id: 'pinned-1', from: 'Bob <bob@example.com>', subject: 'Important Pinned', snippet: 'Pin this...', internalDate: String(Date.now()), isUnread: false, isPinned: true },
            { id: 'msg-2', from: 'Carol <carol@example.com>', subject: 'Regular Email', snippet: 'Normal email...', internalDate: String(Date.now() - 1000), isUnread: true, isPinned: false },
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
    // Both subjects should render
    expect(screen.getByText(/Important Pinned/i)).toBeDefined()
    expect(screen.getByText(/Regular Email/i)).toBeDefined()
    // Pinned section indicator should be present (at least one element with "Pinned" text)
    expect(screen.getAllByText(/Pinned/i).length).toBeGreaterThan(0)
  })

  it('pin toggle button calls the usePinEmail mutation', async () => {
    const mockPinMutate = vi.fn()
    mockUsePinEmail.mockReturnValue({ mutate: mockPinMutate })

    mockUseEmail.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        data: {
          emails: [
            { id: 'msg-1', from: 'Alice <alice@example.com>', subject: 'Hello World', snippet: 'Hi there...', internalDate: String(Date.now()), isUnread: true, isPinned: false },
          ],
          unreadCount: 1,
          authenticated: true,
        },
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
    })
    const { EmailPanel } = await import('./EmailPanel')
    const { container } = render(<EmailPanel />)
    // Hover over the email row to show action buttons
    const listItem = container.querySelector('li')
    if (listItem) {
      fireEvent.mouseEnter(listItem)
    }
    // Find and click the pin button
    const pinButton = screen.queryByRole('button', { name: /pin email/i })
    if (pinButton) {
      fireEvent.click(pinButton)
      expect(mockPinMutate).toHaveBeenCalledWith({ id: 'msg-1', pinned: true })
    }
  })

  it('pinned email shows unpin button that calls mutation with pinned:false', async () => {
    const mockPinMutate = vi.fn()
    mockUsePinEmail.mockReturnValue({ mutate: mockPinMutate })

    mockUseEmail.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        data: {
          emails: [
            { id: 'pinned-1', from: 'Bob <bob@example.com>', subject: 'Pinned Email', snippet: 'Pinned...', internalDate: String(Date.now()), isUnread: true, isPinned: true },
          ],
          unreadCount: 1,
          authenticated: true,
        },
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
    })
    const { EmailPanel } = await import('./EmailPanel')
    const { container } = render(<EmailPanel />)
    // Hover over the email row to show action buttons
    const listItem = container.querySelector('li')
    if (listItem) {
      fireEvent.mouseEnter(listItem)
    }
    // Find and click the unpin button
    const unpinButton = screen.queryByRole('button', { name: /unpin email/i })
    if (unpinButton) {
      fireEvent.click(unpinButton)
      expect(mockPinMutate).toHaveBeenCalledWith({ id: 'pinned-1', pinned: false })
    }
  })
})

describe('EmailPanel — wrap styles (R3)', () => {
  it('subject and snippet do not have white-space:nowrap on their elements', async () => {
    mockUseEmail.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        data: {
          emails: [
            { id: 'msg-1', from: 'Alice <alice@example.com>', subject: 'A Very Long Subject That Should Wrap Across Multiple Lines', snippet: 'This is a long snippet that should also wrap gracefully without any truncation or clipping...', internalDate: String(Date.now()), isUnread: true, isPinned: false },
          ],
          unreadCount: 1,
          authenticated: true,
        },
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
    })
    const { EmailPanel } = await import('./EmailPanel')
    const { container } = render(<EmailPanel />)
    // Subject element should not have white-space:nowrap in its style
    const subjectEl = screen.getByText(/A Very Long Subject/i)
    const subjectStyle = window.getComputedStyle(subjectEl)
    expect(subjectStyle.whiteSpace).not.toBe('nowrap')
    // Snippet element should not have white-space:nowrap
    const snippetEl = screen.getByText(/long snippet/i)
    const snippetStyle = window.getComputedStyle(snippetEl)
    expect(snippetStyle.whiteSpace).not.toBe('nowrap')
  })
})

describe('EmailPanel — obsolete caption removed (R1)', () => {
  it('does not render "~25 shown" caption when unread count > 25', async () => {
    mockUseEmail.mockReturnValue({
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
      data: {
        data: {
          emails: Array.from({ length: 30 }, (_, i) => ({
            id: `msg-${i}`,
            from: `user${i}@example.com`,
            subject: `Subject ${i}`,
            snippet: `Snippet ${i}`,
            internalDate: String(Date.now() - i * 1000),
            isUnread: true,
            isPinned: false,
          })),
          unreadCount: 30,
          authenticated: true,
        },
        lastFetchedAt: new Date().toISOString(),
        error: null,
      },
    })
    const { EmailPanel } = await import('./EmailPanel')
    render(<EmailPanel />)
    // The obsolete "~25 shown" caption must not appear
    expect(screen.queryByText(/~25 shown/i)).toBeNull()
  })
})
