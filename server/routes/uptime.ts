import { Hono } from 'hono'
import type { PanelResponse } from '../providers/types.js'
import type { UptimeData } from '../providers/uptime.js'
import { uptimeProvider } from '../providers/uptime.js'

export const uptimeRoute = new Hono()

uptimeRoute.get('/uptime', async (c) => {
  // V5 input validation — invalid string -> null, never throws
  const raw = c.req.query('lastOpenedAt')
  const lastOpenedAt: string | null =
    raw && !Number.isNaN(new Date(raw).getTime()) ? raw : null

  const response: PanelResponse<UptimeData> = {
    data: null,
    lastFetchedAt: null,
    error: null,
  }

  try {
    // CR-01 FIX: provider.getOrFetch() recomputes digest per lastOpenedAt on cache
    // hit, so data.lastOpenedAt and data.digest are always in sync. The stale
    // { ...data, lastOpenedAt } spread is no longer needed.
    const data = await uptimeProvider.getOrFetch(60_000, lastOpenedAt)
    response.data = data
    response.lastFetchedAt = uptimeProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    // T-02-06: use only err.message (provider strips the key); never include the key
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }

  return c.json(response)
})
