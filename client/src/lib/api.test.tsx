/**
 * client/src/lib/api.test.tsx — mutation behavior tests for Phase 04 review fixes.
 *
 * Covers:
 *   WR-03: a failed (non-ok) archive/mark-read rolls back the optimistic update
 *          (mutationFn throws on non-ok so onError fires).
 *   WR-02: mark-read only decrements unreadCount when the row was actually unread.
 *   WR-04: apply-label performs no optimistic write / no rollback snapshot.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import React from 'react'
import {
  useArchiveEmail,
  useMarkEmailRead,
  useApplyLabel,
  type EmailPanelResponse,
} from './api'

function makeClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
}

function seedEmail(client: QueryClient, overrides?: Partial<EmailPanelResponse['data']>) {
  const data: EmailPanelResponse = {
    data: {
      emails: [
        { id: 'm1', from: 'a@x.com', subject: 's1', snippet: '', internalDate: '2', isUnread: true, isPinned: false },
        { id: 'm2', from: 'b@x.com', subject: 's2', snippet: '', internalDate: '1', isUnread: false, isPinned: false },
      ],
      unreadCount: 10,
      authenticated: true,
      ...(overrides as object),
    },
    lastFetchedAt: null,
    error: null,
  }
  client.setQueryData(['email'], data)
}

function wrapper(client: QueryClient) {
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
}

let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('WR-03: archive rolls back on non-ok response', () => {
  it('restores the removed email when the server rejects the archive', async () => {
    const client = makeClient()
    seedEmail(client)
    // Server rejects (e.g. Gmail error) → res.ok is false.
    fetchMock.mockResolvedValue(new Response('error', { status: 500 }))

    const { result } = renderHook(() => useArchiveEmail(), { wrapper: wrapper(client) })

    await act(async () => {
      result.current.mutate('m1')
      await waitFor(() => expect(result.current.isError).toBe(true))
    })

    // onError must have rolled back: m1 is present again.
    const after = client.getQueryData<EmailPanelResponse>(['email'])
    expect(after?.data?.emails.some((e) => e.id === 'm1')).toBe(true)
  })

  it('does not roll back when the server accepts the archive', async () => {
    const client = makeClient()
    seedEmail(client)
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    const { result } = renderHook(() => useArchiveEmail(), { wrapper: wrapper(client) })
    await act(async () => {
      result.current.mutate('m1')
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
    })

    // Optimistic removal stuck (until onSettled refetch). m1 stays removed.
    const after = client.getQueryData<EmailPanelResponse>(['email'])
    expect(after?.data?.emails.some((e) => e.id === 'm1')).toBe(false)
  })
})

describe('WR-02: mark-read only decrements unreadCount for an unread row', () => {
  it('decrements when the row was unread', async () => {
    const client = makeClient()
    seedEmail(client)
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    const { result } = renderHook(() => useMarkEmailRead(), { wrapper: wrapper(client) })
    await act(async () => {
      result.current.mutate('m1') // m1 is unread
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
    })
    expect(client.getQueryData<EmailPanelResponse>(['email'])?.data?.unreadCount).toBe(9)
  })

  it('does NOT decrement when the row was already read', async () => {
    const client = makeClient()
    seedEmail(client)
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    const { result } = renderHook(() => useMarkEmailRead(), { wrapper: wrapper(client) })
    await act(async () => {
      result.current.mutate('m2') // m2 is already read
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
    })
    expect(client.getQueryData<EmailPanelResponse>(['email'])?.data?.unreadCount).toBe(10)
  })
})

describe('WR-04: apply-label performs no optimistic write', () => {
  it('leaves the email cache untouched on mutate (no snapshot/rollback churn)', async () => {
    const client = makeClient()
    seedEmail(client)
    const before = client.getQueryData<EmailPanelResponse>(['email'])
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    const { result } = renderHook(() => useApplyLabel(), { wrapper: wrapper(client) })
    await act(async () => {
      result.current.mutate({ messageId: 'm1', labelId: 'Label_1' })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
    })

    // No optimistic mutation of the row list / counts before settle.
    const after = client.getQueryData<EmailPanelResponse>(['email'])
    expect(after?.data?.emails.map((e) => e.id)).toEqual(before?.data?.emails.map((e) => e.id))
    expect(after?.data?.unreadCount).toBe(before?.data?.unreadCount)
  })

  it('throws on non-ok response (WR-03 parity for apply-label)', async () => {
    const client = makeClient()
    seedEmail(client)
    fetchMock.mockResolvedValue(new Response('nope', { status: 500 }))

    const { result } = renderHook(() => useApplyLabel(), { wrapper: wrapper(client) })
    await act(async () => {
      result.current.mutate({ messageId: 'm1', labelId: 'Label_1' })
      await waitFor(() => expect(result.current.isError).toBe(true))
    })
  })
})
