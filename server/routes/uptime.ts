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
    const data = await uptimeProvider.getOrFetch(60_000, lastOpenedAt)
    // Echo lastOpenedAt from query param (never re-read from state.json — Pitfall 2)
    response.data = { ...data, lastOpenedAt }
    response.lastFetchedAt = uptimeProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    // T-02-06: use only err.message (provider strips the key); never include the key
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }

  return c.json(response)
})
