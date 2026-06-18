import { Hono } from 'hono'
import type { PanelResponse } from '../providers/types.js'
import type { WeatherData } from '../providers/weather.js'
import { weatherProvider } from '../providers/weather.js'

export const weatherRoute = new Hono()

weatherRoute.get('/weather', async (c) => {
  const response: PanelResponse<WeatherData> = {
    data: null,
    lastFetchedAt: null,
    error: null,
  }

  try {
    // 10-min cache TTL — weather changes slowly (WX-01, WX-02)
    const data = await weatherProvider.getOrFetch(600_000)
    response.data = data
    response.lastFetchedAt = weatherProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }

  return c.json(response)
})
