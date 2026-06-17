import { Hono } from 'hono'
import type { PanelResponse } from '../providers/types.js'
import type { CalendarData } from '../providers/calendar.js'
import { calendarProvider } from '../providers/calendar.js'

export const calendarRoute = new Hono()

calendarRoute.get('/calendar', async (c) => {
  const response: PanelResponse<CalendarData> = {
    data: null,
    lastFetchedAt: null,
    error: null,
  }

  try {
    // 10-min cache TTL (CL-01; calendar poll cadence per UI-SPEC)
    const data = await calendarProvider.getOrFetch(600_000)
    response.data = data
    response.lastFetchedAt = calendarProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }

  return c.json(response)
})
