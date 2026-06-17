/**
 * server/routes/email.ts — GET /api/email → PanelResponse<EmailData>
 *
 * Returns the 25 most recent unread inbox emails with the true unread count
 * (from labels.get(INBOX).messagesUnread per EM-02) and an authenticated flag.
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
  const response: PanelResponse<EmailData> = {
    data: null,
    lastFetchedAt: null,
    error: null,
  }

  try {
    const data = await emailProvider.getOrFetch(300_000)
    response.data = data
    response.lastFetchedAt = emailProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    // AUTH_ERROR is preserved as-is so the panel can render Reconnect vs generic error
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }

  return c.json(response)
})
