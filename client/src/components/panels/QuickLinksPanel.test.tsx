/**
 * QuickLinksPanel component tests — Plan 05-02
 *
 * Covers:
 *   QL-01: renders icon tiles for each configured link
 *   QL-01: http(s) tiles have target="_blank" + rel="noopener noreferrer"
 *   QL-01: app-scheme tiles have NO target attribute
 *   D-13: empty state shows config path + { label, url, icon? } shape hint
 *   D-06: each tile has aria-label + Tooltip content with the link label
 *   Error state: error block + "Retry Connection" button
 *
 * Strategy: vi.mock('@/lib/api') to control useConfig return value.
 * No real network calls. No QueryProvider needed (hook is fully mocked).
 */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { QuickLinksPanel } from './QuickLinksPanel'

// Wrap renders with TooltipProvider (Radix Tooltip requires Provider context)
function renderWithTooltip(ui: React.ReactNode) {
  return render(<TooltipProvider>{ui}</TooltipProvider>)
}

// Mock the useConfig hook so we can control its return value per test
vi.mock('@/lib/api', () => ({
  useConfig: vi.fn(),
}))

import { useConfig } from '@/lib/api'

const mockUseConfig = useConfig as ReturnType<typeof vi.fn>

let refetchSpy: ReturnType<typeof vi.fn>

beforeEach(() => {
  refetchSpy = vi.fn()
  vi.clearAllMocks()
})

describe('QuickLinksPanel', () => {
  describe('QL-01 — populated state', () => {
    it('renders one tile per configured link', () => {
      mockUseConfig.mockReturnValue({
        data: {
          quickLinks: [
            { label: 'GitHub', url: 'https://github.com' },
            { label: 'Spotify', url: 'spotify://', icon: 'Music' },
          ],
        },
        isLoading: false,
        isError: false,
        refetch: refetchSpy,
      })

      renderWithTooltip(<QuickLinksPanel />)

      // Panel heading
      expect(screen.getByRole('heading', { name: /quick links/i })).toBeInTheDocument()
      // Two tiles — each exposed via aria-label
      expect(screen.getByRole('link', { name: 'GitHub' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Spotify' })).toBeInTheDocument()
    })

    it('http(s) anchor has target="_blank" and rel="noopener noreferrer"', () => {
      mockUseConfig.mockReturnValue({
        data: {
          quickLinks: [
            { label: 'GitHub', url: 'https://github.com' },
          ],
        },
        isLoading: false,
        isError: false,
        refetch: refetchSpy,
      })

      renderWithTooltip(<QuickLinksPanel />)

      const anchor = screen.getByRole('link', { name: 'GitHub' })
      expect(anchor).toHaveAttribute('target', '_blank')
      expect(anchor).toHaveAttribute('rel', 'noopener noreferrer')
      expect(anchor).toHaveAttribute('href', 'https://github.com')
    })

    it('app-scheme anchor has NO target attribute and correct href', () => {
      mockUseConfig.mockReturnValue({
        data: {
          quickLinks: [
            { label: 'Spotify', url: 'spotify://', icon: 'Music' },
          ],
        },
        isLoading: false,
        isError: false,
        refetch: refetchSpy,
      })

      renderWithTooltip(<QuickLinksPanel />)

      const anchor = screen.getByRole('link', { name: 'Spotify' })
      expect(anchor).not.toHaveAttribute('target')
      expect(anchor).toHaveAttribute('href', 'spotify://')
    })

    it('renders standalone without an external TooltipProvider (panel is self-sufficient)', () => {
      // Regression: the live app crashed with "Tooltip must be used within
      // TooltipProvider" because the panel relied on an ancestor provider that
      // did not exist outside the test harness. Render with PLAIN render (no
      // renderWithTooltip wrapper) — the panel must provide its own context.
      mockUseConfig.mockReturnValue({
        data: {
          quickLinks: [
            { label: 'GitHub', url: 'https://github.com' },
            { label: 'Spotify', url: 'spotify://', icon: 'Music' },
          ],
        },
        isLoading: false,
        isError: false,
        refetch: refetchSpy,
      })

      expect(() => render(<QuickLinksPanel />)).not.toThrow()
      expect(screen.getByRole('link', { name: 'GitHub' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Spotify' })).toBeInTheDocument()
    })

    it('renders the configured Lucide icon as an <svg> (D-07 priority 1, not a monogram)', () => {
      // Regression: Lucide icons are forwardRef components (typeof "object"),
      // so a `typeof === "function"` guard rejected every config icon and fell
      // through to the letter monogram. A config icon must render a real glyph.
      mockUseConfig.mockReturnValue({
        data: {
          quickLinks: [
            { label: 'Spotify', url: 'spotify://', icon: 'Music' },
          ],
        },
        isLoading: false,
        isError: false,
        refetch: refetchSpy,
      })

      renderWithTooltip(<QuickLinksPanel />)

      const anchor = screen.getByRole('link', { name: 'Spotify' })
      expect(anchor.querySelector('svg')).not.toBeNull()
      // Monogram fallback would render the letter "S" instead of an icon
      expect(anchor.textContent).not.toContain('S')
    })

    it('each tile has aria-label with the link label (D-06)', () => {
      mockUseConfig.mockReturnValue({
        data: {
          quickLinks: [
            { label: 'YouTube', url: 'https://youtube.com' },
          ],
        },
        isLoading: false,
        isError: false,
        refetch: refetchSpy,
      })

      renderWithTooltip(<QuickLinksPanel />)

      const tile = screen.getByRole('link', { name: 'YouTube' })
      expect(tile).toHaveAttribute('aria-label', 'YouTube')
    })

    it('tile exposes label via aria-label (Tooltip label accessible)', () => {
      mockUseConfig.mockReturnValue({
        data: {
          quickLinks: [
            { label: 'Discord', url: 'discord://', icon: 'MessageSquare' },
          ],
        },
        isLoading: false,
        isError: false,
        refetch: refetchSpy,
      })

      renderWithTooltip(<QuickLinksPanel />)

      // The tile anchor has aria-label="Discord" (D-06 accessibility).
      // TooltipContent is portaled and only appears on hover in jsdom — we verify
      // the accessible label which is the semantic equivalent.
      const tile = screen.getByRole('link', { name: 'Discord' })
      expect(tile).toHaveAttribute('aria-label', 'Discord')
    })
  })

  describe('D-13 — empty state', () => {
    it('shows helpful hint with config path and shape when quickLinks is empty', () => {
      mockUseConfig.mockReturnValue({
        data: { quickLinks: [] },
        isLoading: false,
        isError: false,
        refetch: refetchSpy,
      })

      renderWithTooltip(<QuickLinksPanel />)

      // Must mention the config file path
      expect(screen.getByText(/~\/.config\/dailydash\/config\.json/)).toBeInTheDocument()
      // Must mention the shape
      expect(screen.getByText(/\{ label, url, icon\? \}/)).toBeInTheDocument()
    })
  })

  describe('Error state', () => {
    it('renders error block with Retry Connection button when isError is true', () => {
      mockUseConfig.mockReturnValue({
        data: undefined,
        isLoading: false,
        isError: true,
        refetch: refetchSpy,
      })

      renderWithTooltip(<QuickLinksPanel />)

      expect(screen.getByText(/could not load quick links/i)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /retry connection/i })).toBeInTheDocument()
    })

    it('calls refetch when Retry Connection is clicked', async () => {
      const user = userEvent.setup()
      mockUseConfig.mockReturnValue({
        data: undefined,
        isLoading: false,
        isError: true,
        refetch: refetchSpy,
      })

      renderWithTooltip(<QuickLinksPanel />)

      await user.click(screen.getByRole('button', { name: /retry connection/i }))
      expect(refetchSpy).toHaveBeenCalledOnce()
    })

    it('renders error block when data is undefined (no data case)', () => {
      mockUseConfig.mockReturnValue({
        data: undefined,
        isLoading: false,
        isError: false,
        refetch: refetchSpy,
      })

      renderWithTooltip(<QuickLinksPanel />)

      // No data, no error — should show error block (isError || !config check)
      expect(screen.getByRole('button', { name: /retry connection/i })).toBeInTheDocument()
    })
  })

  describe('Loading state', () => {
    it('renders loading skeleton when isLoading is true', () => {
      mockUseConfig.mockReturnValue({
        data: undefined,
        isLoading: true,
        isError: false,
        refetch: refetchSpy,
      })

      renderWithTooltip(<QuickLinksPanel />)

      // Panel heading still renders (PanelShell never unmounted)
      expect(screen.getByRole('heading', { name: /quick links/i })).toBeInTheDocument()
      // No tiles in loading state
      expect(screen.queryByRole('link')).not.toBeInTheDocument()
    })
  })
})
