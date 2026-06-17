import { Hono } from 'hono'
import type { PanelResponse } from '../providers/types.js'
import type { AgentsData } from '../providers/agents.js'
import { agentsProvider } from '../providers/agents.js'

export const agentsRoute = new Hono()

agentsRoute.get('/agents', async (c) => {
  const response: PanelResponse<AgentsData> = {
    data: null,
    lastFetchedAt: null,
    error: null,
  }

  try {
    // D-12: maxAgeMs=0 — filesystem reads are cheap, always fetch fresh
    const data = await agentsProvider.getOrFetch(0)
    response.data = data
    response.lastFetchedAt = agentsProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    // T-03-08: use only err.message; no stack/path beyond the message
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }

  return c.json(response)
})
