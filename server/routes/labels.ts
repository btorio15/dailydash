/**
 * server/routes/labels.ts — GET /api/labels → { labels: Label[] }
 *
 * Returns the user's Gmail labels for the label picker (D-05, EM-05).
 * Labels are stable and cacheable — the client uses staleTime: Infinity.
 *
 * Response shape: { labels: Array<{ id, name, type, messageListVisibility, labelListVisibility }> }
 * or { labels: [], error: string } on failure.
 *
 * T-04-15: gmail client built server-side — no tokens in response.
 */
import { Hono } from 'hono'
import { google } from 'googleapis'
import { getOAuth2Client } from '../auth/oauth.js'
import { isGoogleAuthError } from '../auth/error.js'

export const labelsRoute = new Hono()

labelsRoute.get('/labels', async (c) => {
  try {
    const auth = await getOAuth2Client()
    const gmail = google.gmail({ version: 'v1', auth })
    const res = await gmail.users.labels.list({ userId: 'me' })
    return c.json({ labels: res.data.labels ?? [] })
  } catch (err) {
    // WR-05: classify auth errors the same way the providers do so the panel can
    // render Reconnect; never echo the raw googleapis err.message to the browser
    // (BFF posture — error detail must not leak).
    if (isGoogleAuthError(err)) {
      return c.json({ labels: [], error: 'AUTH_ERROR' }, 401)
    }
    return c.json({ labels: [], error: 'Failed to load labels' }, 500)
  }
})
