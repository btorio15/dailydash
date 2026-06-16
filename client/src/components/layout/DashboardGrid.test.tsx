/**
 * DashboardGrid component tests (Task 1, Plan 01-03)
 * RED phase: all 7 named panels render as h2 headings, with shimmer skeletons
 *
 * Updated (Plan 02-05): DashboardGrid now renders <UptimePanel /> in the 'uptime'
 * slot, which calls useUptime() → useQuery(). Wrap render in QueryClientProvider
 * to satisfy TanStack Query's context requirement. useUptime is NOT mocked so the
 * test just needs the provider present (the query will be in loading state since
 * there is no real network in jsdom).
 */
import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { DashboardGrid } from './DashboardGrid'

function renderWithQuery(ui: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // Disable retries in tests so queries fail fast without timeouts
        retry: false,
        // Prevent background refetch intervals from firing during test
        refetchInterval: false,
      },
    },
  })
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  )
}

describe('DashboardGrid', () => {
  it('renders all 7 named panel headings', () => {
    renderWithQuery(<DashboardGrid />)

    expect(screen.getByRole('heading', { name: /uptime/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /email/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /weather/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /agents/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /notes/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /calendar/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /quick links/i })).toBeInTheDocument()
  })

  it('renders all 7 panel headings as h2 elements (semantic accessibility)', () => {
    renderWithQuery(<DashboardGrid />)

    const headings = screen.getAllByRole('heading', { level: 2 })
    const panelNames = ['UPTIME', 'EMAIL', 'WEATHER', 'AGENTS', 'NOTES', 'CALENDAR', 'QUICK LINKS']

    for (const name of panelNames) {
      const heading = headings.find(h => h.textContent?.trim().includes(name))
      expect(heading, `Expected h2 for panel "${name}"`).toBeTruthy()
      expect(heading?.tagName).toBe('H2')
    }
  })

  it('renders at least one shimmer skeleton element (.shimmer class)', () => {
    const { container } = renderWithQuery(<DashboardGrid />)
    const shimmerElements = container.querySelectorAll('.shimmer')
    expect(shimmerElements.length).toBeGreaterThan(0)
  })
})
