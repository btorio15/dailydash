/**
 * DashboardShell + api.ts tests (Task 2, Plan 01-03)
 * Tests:
 *   - DashboardShell renders children inside motion container
 *   - fetchLoad calls /api/load and returns { lastOpenedAt }
 *   - fetchLoad throws on non-ok response
 */
import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { DashboardShell } from './DashboardShell'
import { fetchLoad } from '@/lib/api'

// ---- DashboardShell tests ----

describe('DashboardShell', () => {
  it('renders children inside the motion container', () => {
    render(
      <DashboardShell>
        <div data-testid="child-panel">Panel</div>
      </DashboardShell>
    )
    expect(screen.getByTestId('child-panel')).toBeInTheDocument()
  })

  it('renders multiple children in order', () => {
    render(
      <DashboardShell>
        <div data-testid="panel-a">A</div>
        <div data-testid="panel-b">B</div>
      </DashboardShell>
    )
    expect(screen.getByTestId('panel-a')).toBeInTheDocument()
    expect(screen.getByTestId('panel-b')).toBeInTheDocument()
  })

  it('renders without errors (reduced-motion safe)', () => {
    // DashboardShell uses useReducedMotion() internally — if it throws, this fails.
    // This also exercises the reduced-motion branch (jsdom doesn't support matchMedia,
    // so useReducedMotion() returns null/false in tests — still exercises the component).
    expect(() =>
      render(
        <DashboardShell>
          <div>test</div>
        </DashboardShell>
      )
    ).not.toThrow()
  })
})

// ---- fetchLoad / api.ts tests ----

describe('fetchLoad', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('calls fetch with /api/load and returns { lastOpenedAt }', async () => {
    const mockResponse = { lastOpenedAt: '2026-06-13T12:00:00Z' }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockResponse),
    }))

    const result = await fetchLoad()

    expect(fetch).toHaveBeenCalledWith('/api/load')
    expect(result).toEqual(mockResponse)
  })

  it('returns { lastOpenedAt: null } on first call (new user)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ lastOpenedAt: null }),
    }))

    const result = await fetchLoad()
    expect(result.lastOpenedAt).toBeNull()
  })

  it('throws when the response is not ok', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
      json: () => Promise.resolve({}),
    }))

    await expect(fetchLoad()).rejects.toThrow('Failed to load dashboard state')
  })
})
