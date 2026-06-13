/**
 * API client — client-side wiring for the Hono BFF.
 *
 * fetchLoad() hits GET /api/load (via Vite proxy → Hono :4000).
 * useDashboardLoad() wraps it in TanStack Query with staleTime: Infinity
 * (load is a once-per-session write side effect — no re-fetching needed).
 *
 * Contract from Plan 01: GET /api/load → { lastOpenedAt: string | null }
 */
import { useQuery } from '@tanstack/react-query'

export interface LoadResponse {
  lastOpenedAt: string | null
}

/**
 * Fetch the dashboard load state from the backend.
 * Throws if the response is not ok.
 */
export async function fetchLoad(): Promise<LoadResponse> {
  const res = await fetch('/api/load')
  if (!res.ok) {
    throw new Error(`Failed to load dashboard state: ${res.status} ${res.statusText}`)
  }
  return res.json() as Promise<LoadResponse>
}

/**
 * TanStack Query hook for the dashboard load call.
 * staleTime: Infinity — only fetch once per session (lastOpenedAt is a write
 * side effect on the backend; re-fetching would overwrite the timestamp).
 */
export function useDashboardLoad() {
  return useQuery({
    queryKey: ['dashboard-load'],
    queryFn: fetchLoad,
    staleTime: Infinity,
  })
}
