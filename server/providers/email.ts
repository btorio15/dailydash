/**
 * server/providers/email.ts — EmailProvider: PanelProvider<EmailData>
 *
 * Fetches time-windowed unread inbox emails via the Gmail API.
 *
 * Window: windowStart = Math.min(now − 24h, lastOpenedAtMs) — the EARLIER
 * of the two instants, giving the LONGER lookback. When lastOpenedAt is null
 * (first open), uses now − 24h.
 *
 * Gmail query: `is:unread in:inbox -in:spam -category:promotions after:<epochSeconds>` (T-IE4-04 / R4).
 * maxResults safety cap: 100 (not 25 — the time window is the primary bound).
 *
 * Pinned merge: reads pinned_emails from local SQLite, fetches METADATA for each
 * pinned id, marks isPinned:true, prepends above the windowed-unread list.
 * De-duplicates: a pinned id present in the window appears once (in pinned group).
 * 404 pinned ids are skipped and auto-unpinned from pinned_emails.
 *
 * unreadCount: number of unread emails in the returned windowed set. Pinned-but-read
 * emails do NOT increment the count. (Replaces the old labels.get(INBOX) total.)
 *
 * Auth short-circuit: if !isAuthenticated(), returns authenticated:false.
 *
 * Auth error classification (Pattern 7, Pitfall 10):
 *   invalid_grant / 'Token has been expired' / status 401 → throw Error('AUTH_ERROR')
 *   Other errors → rethrow original message
 *
 * Security:
 *   T-04-13: Never log email subjects/snippets/senders.
 *   T-04-15: BFF pattern — gmail calls server-side only; no tokens in response.
 *   T-04-16: AUTH_ERROR classification so panel shows Reconnect, not generic retry.
 *   T-04-17: isPinned field added; content rendered as React text children only.
 *   T-IE4-04: XSS prevention — never dangerouslySetInnerHTML (enforced in UI layer).
 */
import { google } from 'googleapis'
import { eq } from 'drizzle-orm'
import type { PanelProvider } from './types.js'
import { getOAuth2Client, isAuthenticated } from '../auth/oauth.js'
import { db } from '../db/client.js'
import { pinnedEmails } from '../db/schema.js'

// ─── Public types ─────────────────────────────────────────────────────────────

export interface EmailMessage {
  id: string
  from: string
  subject: string
  snippet: string
  internalDate: string
  isUnread: boolean
  /** true = this message is in the local pinned_emails table and renders at the top */
  isPinned: boolean
}

export interface EmailData {
  emails: EmailMessage[]
  unreadCount: number
  /** false → panel renders Connect state (D-01); true → panel renders data */
  authenticated: boolean
}

// ─── Constants ────────────────────────────────────────────────────────────────

const MAX_RESULTS = 100
const MS_24H = 24 * 60 * 60 * 1000

// ─── Window computation ───────────────────────────────────────────────────────

/**
 * Compute windowStart epoch ms.
 *
 * windowStart = Math.min(now − 24h, lastOpenedAtMs)
 * The LOWER epoch ms value = the EARLIER instant = the LONGER lookback.
 * "Show me everything since the longer of: 24h ago OR since I last opened the dashboard."
 *
 * When lastOpenedAt is null (first open ever), defaults to now − 24h.
 * When lastOpenedAt is an invalid date string, falls back to now − 24h.
 */
function computeWindowStart(lastOpenedAt: string | null): number {
  const now = Date.now()
  const twentyFourHoursAgoMs = now - MS_24H
  if (!lastOpenedAt) return twentyFourHoursAgoMs
  const lastOpenedAtMs = new Date(lastOpenedAt).getTime()
  if (!Number.isFinite(lastOpenedAtMs)) return twentyFourHoursAgoMs
  // Math.min → earlier timestamp → longer lookback window
  return Math.min(twentyFourHoursAgoMs, lastOpenedAtMs)
}

// ─── EmailProvider ────────────────────────────────────────────────────────────

export class EmailProvider implements PanelProvider<EmailData> {
  readonly id = 'email'
  lastFetchedAt: Date | null = null
  private cachedData: EmailData | null = null
  /**
   * The lastOpenedAt string the cached snapshot was built for.
   * Used for window-aware cache invalidation: if a different lastOpenedAt arrives,
   * re-fetch so the new window is honored.
   * Stored as a string (not computed epoch ms) so null===null comparisons work.
   */
  private cachedLastOpenedAt: string | null | undefined = undefined

  /**
   * Fetch fresh email data from Gmail for a given window.
   *
   * Short-circuits to { emails: [], unreadCount: 0, authenticated: false } when
   * isAuthenticated() is false — no Gmail API call is made.
   *
   * When authenticated:
   *  1. Compute windowStart from lastOpenedAt (longer of 24h / since-last-open).
   *  2. Build Gmail query: `is:unread in:inbox -in:spam after:<epochSeconds>`.
   *  3. messages.list(maxResults 100) → message IDs.
   *  4. Promise.all messages.get(METADATA) for each ID.
   *  5. Map to EmailMessage with isPinned:false; set unreadCount from windowed set.
   *  6. Fetch pinned_emails from DB → messages.get METADATA → mark isPinned:true.
   *  7. De-duplicate (pinned id appearing in windowed set → remove from windowed).
   *  8. Prepend pinned group above windowed list.
   *  9. unreadCount = count of windowed unread only (pinned-but-read excluded).
   *
   * Throws Error('AUTH_ERROR') on invalid_grant/401; rethrows other errors.
   */
  async fetch(lastOpenedAt: string | null = null): Promise<EmailData> {
    // Short-circuit when not authenticated — drives Connect state in the panel (D-01)
    if (!isAuthenticated()) {
      return { emails: [], unreadCount: 0, authenticated: false }
    }

    const windowStart = computeWindowStart(lastOpenedAt)

    try {
      const auth = await getOAuth2Client()
      const gmail = google.gmail({ version: 'v1', auth })

      // Window-bound Gmail query — T-IE4-04/R4: -in:spam -category:promotions; T-IE4-05: maxResults cap
      const epochSeconds = Math.floor(windowStart / 1000)
      const listRes = await gmail.users.messages.list({
        userId: 'me',
        q: `is:unread in:inbox -in:spam -category:promotions after:${epochSeconds}`,
        maxResults: MAX_RESULTS,
      })
      const messageRefs = listRes.data.messages ?? []

      // Fetch METADATA for windowed messages in parallel
      const messageResults = await Promise.all(
        messageRefs.map((m) =>
          gmail.users.messages.get({
            userId: 'me',
            id: m.id!,
            format: 'METADATA',
            metadataHeaders: ['From', 'Subject', 'Date'],
          })
        )
      )

      // Map to EmailMessage — T-04-13: only typed fields, no logging; isPinned:false for windowed
      const windowedEmails: EmailMessage[] = messageResults.map((res) => {
        const headers = res.data.payload?.headers ?? []
        const from = headers.find((h) => h.name === 'From')?.value ?? ''
        const subject = headers.find((h) => h.name === 'Subject')?.value ?? ''
        return {
          id: res.data.id!,
          from,
          subject,
          snippet: res.data.snippet ?? '',
          internalDate: res.data.internalDate ?? '0',
          isUnread: (res.data.labelIds ?? []).includes('UNREAD'),
          isPinned: false,
        }
      })

      // EM-02 (updated): unreadCount from windowed set, not labels.get(INBOX)
      const windowedUnreadCount = windowedEmails.filter((e) => e.isUnread).length

      // ─── Pinned merge ──────────────────────────────────────────────────────
      // 1. Read pinned message ids from local DB (ordered by pinnedAt desc — newest pin first)
      const pinnedRows = db
        .select()
        .from(pinnedEmails)
        .orderBy(pinnedEmails.pinnedAt)
        .all()

      const pinnedGroup: EmailMessage[] = []
      const windowedIdSet = new Set(windowedEmails.map((e) => e.id))

      for (const row of pinnedRows) {
        const { messageId } = row
        try {
          const res = await gmail.users.messages.get({
            userId: 'me',
            id: messageId,
            format: 'METADATA',
            metadataHeaders: ['From', 'Subject', 'Date'],
          })
          const headers = res.data.payload?.headers ?? []
          const from = headers.find((h) => h.name === 'From')?.value ?? ''
          const subject = headers.find((h) => h.name === 'Subject')?.value ?? ''
          pinnedGroup.push({
            id: res.data.id!,
            from,
            subject,
            snippet: res.data.snippet ?? '',
            internalDate: res.data.internalDate ?? '0',
            isUnread: (res.data.labelIds ?? []).includes('UNREAD'),
            isPinned: true,
          })
        } catch (err) {
          const errStatus = (err as { status?: number }).status
          const errMsg = err instanceof Error ? err.message : String(err)
          const is404 =
            errStatus === 404 ||
            errMsg.includes('Requested entity was not found')
          if (is404) {
            // Auto-unpin: remove stale id from pinned_emails (T-IE4-04: silent cleanup)
            db.delete(pinnedEmails).where(eq(pinnedEmails.messageId, messageId)).run()
            // T-04-13: do not log the messageId or email content
          }
          // Skip this id regardless of error type
        }
      }

      // De-duplicate: remove pinned ids from windowed list so they appear once (in pinned group)
      const dedupedWindowed = windowedEmails.filter((e) => !pinnedGroup.find((p) => p.id === e.id))

      // Merge: pinned section above, windowed below
      const emails = [...pinnedGroup, ...dedupedWindowed]

      this.lastFetchedAt = new Date()
      this.cachedLastOpenedAt = lastOpenedAt
      this.cachedData = { emails, unreadCount: windowedUnreadCount, authenticated: true }
      return this.cachedData
    } catch (err) {
      // Auth error classification (Pattern 7 / Pitfall 10)
      // T-04-16: classify auth vs generic errors so panel shows Reconnect, not generic retry
      const msg = err instanceof Error ? err.message : String(err)
      const isAuthErr =
        msg.includes('invalid_grant') ||
        msg.includes('Token has been expired') ||
        (err as { status?: number }).status === 401
      if (isAuthErr) {
        // CR-02: A revoked/expired token is authoritative. Drop the stale
        // authenticated:true snapshot so subsequent (and concurrent) getOrFetch
        // callers don't keep serving pre-revocation data for the rest of the TTL.
        this.cachedData = null
        this.lastFetchedAt = null
        this.cachedLastOpenedAt = undefined
      }
      throw new Error(isAuthErr ? 'AUTH_ERROR' : msg)
    }
  }

  /**
   * Drop the cached snapshot so the next getOrFetch re-fetches from Gmail.
   * Called by the triage route after a successful gmail modify (EM-03/04/05).
   * Also called by the pin route after toggling a pin.
   * Mirrors the CR-02 auth-error path that already nulls these fields.
   */
  invalidate(): void {
    this.cachedData = null
    this.lastFetchedAt = null
    this.cachedLastOpenedAt = undefined
  }

  /**
   * Return cached data if still fresh (within maxAgeMs) AND windowStart matches,
   * else call fetch(). Routes always call this — never fetch() directly.
   *
   * Window-awareness: if lastOpenedAt produces a different windowStart than the
   * cached snapshot, we re-fetch even within the TTL. This ensures a new session
   * (new lastOpenedAt) always sees its correct window, not a stale one.
   */
  async getOrFetch(maxAgeMs: number, lastOpenedAt: string | null = null): Promise<EmailData> {
    const now = Date.now()
    // Window-aware cache check: compare the lastOpenedAt string (not computed epoch ms),
    // so null===null and same ISO string hits the cache correctly regardless of when
    // computeWindowStart is called (avoids sub-millisecond drift false misses).
    if (
      this.cachedData !== null &&
      this.lastFetchedAt !== null &&
      now - this.lastFetchedAt.getTime() < maxAgeMs &&
      this.cachedLastOpenedAt === lastOpenedAt
    ) {
      return this.cachedData
    }
    return this.fetch(lastOpenedAt)
  }
}

// Singleton — never re-instantiate per request or the in-memory cache is lost
export const emailProvider = new EmailProvider()
