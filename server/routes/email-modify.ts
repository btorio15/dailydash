/**
 * server/routes/email-modify.ts — POST /api/email/modify
 *
 * Triage endpoint for Gmail messages: archive, mark-read, apply-label.
 *
 * Request body (validated with Zod per T-04-12):
 *   { id: string, action: 'archive' | 'mark-read' | 'apply-label', labelId?: string }
 *
 * Actions (per RESEARCH.md Pattern 4):
 *   archive      → removeLabelIds: ['INBOX']   (EM-03)
 *   mark-read    → removeLabelIds: ['UNREAD']  (EM-04)
 *   apply-label  → addLabelIds: [labelId]      (EM-05); requires labelId (400 if missing)
 *
 * Threat mitigations:
 *   T-04-12: Zod validates body — unknown actions and missing labelId are rejected
 *   T-04-15: gmail client built server-side via getOAuth2Client() — no tokens in response
 */
import { Hono } from 'hono'
import { z } from 'zod'
import { google } from 'googleapis'
import { getOAuth2Client } from '../auth/oauth.js'
import { isGoogleAuthError } from '../auth/error.js'
import { emailProvider } from '../providers/email.js'

// Zod schema for request body validation (T-04-12)
const ModifyBodySchema = z.object({
  id: z.string().min(1),
  action: z.enum(['archive', 'mark-read', 'apply-label']),
  labelId: z.string().min(1).optional(),
})

export const emailModifyRoute = new Hono()

// Route defined with full /api prefix so emailModifyRoute.fetch() tests work with full URLs.
// app.ts mounts via app.route('/api', emailModifyRoute) which would strip the prefix,
// but since this route includes /api internally we mount at root instead.
// (Same pattern as authRoute in Plan 03 — see app.ts comments.)
emailModifyRoute.post('/api/email/modify', async (c) => {
  // Parse + validate request body
  let body: { id: string; action: 'archive' | 'mark-read' | 'apply-label'; labelId?: string }
  try {
    const raw = await c.req.json()
    const result = ModifyBodySchema.safeParse(raw)
    if (!result.success) {
      return c.json({ ok: false, error: 'Invalid request body' }, 400)
    }
    body = result.data
  } catch {
    return c.json({ ok: false, error: 'Invalid JSON body' }, 400)
  }

  // Validate apply-label requires labelId
  if (body.action === 'apply-label' && !body.labelId) {
    return c.json({ ok: false, error: 'labelId required for apply-label action' }, 400)
  }

  try {
    const auth = await getOAuth2Client()
    const gmail = google.gmail({ version: 'v1', auth })

    if (body.action === 'archive') {
      // EM-03: Remove from INBOX — message stays in All Mail
      await gmail.users.messages.modify({
        userId: 'me',
        id: body.id,
        requestBody: { removeLabelIds: ['INBOX'] },
      })
    } else if (body.action === 'mark-read') {
      // EM-04: Remove UNREAD label
      await gmail.users.messages.modify({
        userId: 'me',
        id: body.id,
        requestBody: { removeLabelIds: ['UNREAD'] },
      })
    } else if (body.action === 'apply-label') {
      // EM-05: Add the user-selected label (labelId validated above)
      await gmail.users.messages.modify({
        userId: 'me',
        id: body.id,
        requestBody: { addLabelIds: [body.labelId!] },
      })
    }

    // EM-03/04/05: Bust the server-side email cache so the next refetch
    // reflects the modification rather than serving the stale 5-min-TTL snapshot.
    emailProvider.invalidate()
    return c.json({ ok: true })
  } catch (err) {
    // WR-05: classify auth errors so the panel can render Reconnect, and NEVER echo
    // the raw googleapis err.message to the client (T-04-13 / BFF — error detail leak).
    if (isGoogleAuthError(err)) {
      return c.json({ ok: false, error: 'AUTH_ERROR' }, 401)
    }
    return c.json({ ok: false, error: 'Modify failed' }, 500)
  }
})
