/**
 * server/routes/email-pin.ts — POST /api/email/pin
 *
 * Toggles a Gmail message in the local pinned_emails SQLite table.
 *
 * Request body (Zod-validated, T-IE4-01):
 *   { id: string, pinned: boolean }
 *
 * Actions:
 *   pinned:true  → INSERT INTO pinned_emails ... ON CONFLICT DO NOTHING
 *   pinned:false → DELETE FROM pinned_emails WHERE message_id = id
 *
 * After the DB write, invalidates the email cache so the next GET /api/email
 * reflects the change (mirrors emailModifyRoute's cache-bust pattern).
 *
 * No Gmail API call is made — this is a local DB operation only.
 * No AUTH_ERROR classification needed (no OAuth interaction).
 *
 * Security:
 *   T-IE4-01: Zod body validation; safeParse → 400 on invalid/non-JSON
 *   T-04-13: no email content logged
 *   T-04-15: BFF pattern; no tokens in response
 */
import { Hono } from 'hono'
import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { db } from '../db/client.js'
import { pinnedEmails } from '../db/schema.js'
import { emailProvider } from '../providers/email.js'

// Zod schema for request body validation (T-IE4-01)
const PinBodySchema = z.object({
  id: z.string().min(1),
  pinned: z.boolean(),
})

export const emailPinRoute = new Hono()

// Route defined with full /api prefix so emailPinRoute.fetch() tests work with full URLs.
// app.ts mounts via app.route('/') — same pattern as emailModifyRoute.
emailPinRoute.post('/api/email/pin', async (c) => {
  // Parse + validate request body
  let body: { id: string; pinned: boolean }
  try {
    const raw = await c.req.json()
    const result = PinBodySchema.safeParse(raw)
    if (!result.success) {
      return c.json({ ok: false, error: 'Invalid request body' }, 400)
    }
    body = result.data
  } catch {
    return c.json({ ok: false, error: 'Invalid JSON body' }, 400)
  }

  try {
    if (body.pinned) {
      // Pin: insert with current timestamp; ignore duplicate (idempotent)
      db.insert(pinnedEmails)
        .values({ messageId: body.id, pinnedAt: Date.now() })
        .onConflictDoNothing()
        .run()
    } else {
      // Unpin: remove from table
      db.delete(pinnedEmails).where(eq(pinnedEmails.messageId, body.id)).run()
    }

    // Bust the email cache so the next GET /api/email reflects the change
    emailProvider.invalidate()
    return c.json({ ok: true })
  } catch {
    return c.json({ ok: false, error: 'Pin failed' }, 500)
  }
})
