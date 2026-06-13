/**
 * App — the walking skeleton root component.
 *
 * Composition: QueryProvider → useDashboardLoad → DashboardShell → DashboardGrid
 *
 * Mount flow:
 *   1. QueryProvider provides the shared QueryClient
 *   2. useDashboardLoad() fires GET /api/load (once per session, staleTime: Infinity)
 *   3. On success: updates Zustand store with lastOpenedAt
 *   4. DashboardShell animates in with Framer Motion stagger
 *   5. DashboardGrid renders 7 panels with shimmer skeletons
 *
 * Pitfall 4 compliance: DashboardShell and DashboardGrid are never conditionally
 * rendered based on query state — loading is passed as a prop so the motion.div
 * wrappers never unmount on refetch (entrance does not replay on refetch).
 */
import { useEffect } from 'react'
import { QueryProvider } from '@/providers/QueryProvider'
import { useDashboardLoad } from '@/lib/api'
import { useUIStore } from '@/store/ui-state'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { DashboardGrid } from '@/components/layout/DashboardGrid'

/** Inner component so useDashboardLoad runs inside QueryProvider */
function Dashboard() {
  const { data, isLoading } = useDashboardLoad()
  const setLastOpenedAt = useUIStore((s) => s.setLastOpenedAt)

  // Populate UI store when /api/load resolves
  useEffect(() => {
    if (data) {
      setLastOpenedAt(data.lastOpenedAt)
    }
  }, [data, setLastOpenedAt])

  return (
    <DashboardShell>
      <DashboardGrid isLoading={isLoading} />
    </DashboardShell>
  )
}

export function App() {
  return (
    <QueryProvider>
      <Dashboard />
    </QueryProvider>
  )
}
