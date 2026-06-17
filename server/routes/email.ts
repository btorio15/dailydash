/**
 * server/routes/email.ts — GET /api/email → PanelResponse<EmailData>
 *
 * Returns time-windowed unread inbox emails with the windowed unread count
 * and an authenticated flag.
 *
 * lastOpenedAt query param (T-IE4-02): validated to null when not a parseable
 * ISO date; forwarded to emailProvider.getOrFetch() to compute windowStart
 * (mirrors uptime.ts pattern exactly).
 *
 * TTL: 300_000ms (5 min) matching the email poll cadence from PATTERNS.md.
 *
 * AUTH_ERROR is preserved in response.error — the panel checks for this string
 * to render the Reconnect state (D-02, T-04-16).
 */
import { Hono } from 'hono'
import type { PanelResponse } from '../providers/types.js'
import type { EmailData } from '../providers/email.js'
import { emailProvider } from '../providers/email.js'

export const emailRoute = new Hono()

emailRoute.get('/email', async (c) => {
  // T-IE4-02: validate lastOpenedAt to null if unparseable (mirror uptime.ts)
  const raw = c.req.query('lastOpenedAt')
  const lastOpenedAt: string | null =
    raw && !Number.isNaN(new Date(raw).getTime()) ? raw : null

  const response: PanelResponse<EmailData> = {
    data: null,
    lastFetchedAt: null,
    error: null,
  }

  try {
    const data = await emailProvider.getOrFetch(300_000, lastOpenedAt)
    response.data = data
    response.lastFetchedAt = emailProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    // AUTH_ERROR is preserved as-is so the panel can render Reconnect vs generic error
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }

  return c.json(response)
})
