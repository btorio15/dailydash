import { Hono } from 'hono'
import type { PanelResponse } from '../providers/types.js'
import type { NotesData } from '../providers/notes.js'
import { notesProvider } from '../providers/notes.js'

export const notesRoute = new Hono()

notesRoute.get('/notes', async (c) => {
  const response: PanelResponse<NotesData> = {
    data: null,
    lastFetchedAt: null,
    error: null,
  }

  try {
    // D-12: maxAgeMs=0 — filesystem reads are cheap, always fetch fresh
    const data = await notesProvider.getOrFetch(0)
    response.data = data
    response.lastFetchedAt = notesProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    // T-03-08: use only err.message; no stack/path beyond the message
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }

  return c.json(response)
})
