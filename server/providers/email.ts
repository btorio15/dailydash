/**
 * server/providers/email.ts — EmailProvider: PanelProvider<EmailData>
 *
 * Fetches the ~25 most recent unread inbox emails via the Gmail API.
 * The true unread count comes from labels.get(INBOX).messagesUnread
 * (independent of the 25-row display cap per D-08).
 *
 * Auth short-circuit: if !isAuthenticated(), returns authenticated:false
 * without making any Gmail API call — the panel renders a Connect state.
 *
 * Auth error classification (Pattern 7, Pitfall 10):
 *   invalid_grant / 'Token has been expired' / status 401 → throw Error('AUTH_ERROR')
 *   Other errors → rethrow original message
 *
 * Security:
 *   T-04-13: Never log email subjects/snippets/senders.
 *   T-04-15: BFF pattern — gmail calls server-side only; no tokens in response.
 *   T-04-16: AUTH_ERROR classification so panel shows Reconnect, not generic retry.
 */
import { google } from 'googleapis'
import type { PanelProvider } from './types.js'
import { getOAuth2Client, isAuthenticated } from '../auth/oauth.js'

// ─── Public types ─────────────────────────────────────────────────────────────

export interface EmailMessage {
  id: string
  from: string
  subject: string
  snippet: string
  internalDate: string
  isUnread: boolean
}

export interface EmailData {
  emails: EmailMessage[]
  unreadCount: number
  /** false → panel renders Connect state (D-01); true → panel renders data */
  authenticated: boolean
}

// ─── Constants ────────────────────────────────────────────────────────────────

const EMAIL_CAP = 25

// ─── EmailProvider ────────────────────────────────────────────────────────────

export class EmailProvider implements PanelProvider<EmailData> {
  readonly id = 'email'
  lastFetchedAt: Date | null = null
  private cachedData: EmailData | null = null

  /**
   * Fetch fresh email data from Gmail.
   *
   * Short-circuits to { emails: [], unreadCount: 0, authenticated: false } when
   * isAuthenticated() is false — no Gmail API call is made.
   *
   * When authenticated:
   *  1. labels.get(INBOX) → true unreadCount (EM-02, independent of 25-cap)
   *  2. messages.list(q='is:unread in:inbox', maxResults 25) → message IDs
   *  3. Promise.all messages.get(format METADATA, headers From/Subject/Date) → rows
   *  4. Map rows newest-first and return
   *
   * Throws Error('AUTH_ERROR') on invalid_grant/401; rethrows other errors.
   */
  async fetch(): Promise<EmailData> {
    // Short-circuit when not authenticated — drives Connect state in the panel (D-01)
    if (!isAuthenticated()) {
      return { emails: [], unreadCount: 0, authenticated: false }
    }

    try {
      const auth = await getOAuth2Client()
      const gmail = google.gmail({ version: 'v1', auth })

      // EM-02: True unread count from INBOX label (NOT resultSizeEstimate, per D-08)
      const labelRes = await gmail.users.labels.get({ userId: 'me', id: 'INBOX' })
      const unreadCount = labelRes.data.messagesUnread ?? 0

      // EM-01: List most recent 25 unread inbox messages (newest first — default order)
      const listRes = await gmail.users.messages.list({
        userId: 'me',
        q: 'is:unread in:inbox',
        maxResults: EMAIL_CAP,
      })
      const messageRefs = listRes.data.messages ?? []

      // Fetch METADATA for all messages in parallel (Pitfall 9: 25 requests is within quota)
      // format METADATA + metadataHeaders avoids downloading full message bodies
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

      // Map to EmailMessage — T-04-13: only typed fields (sender/subject/snippet), no logging
      const emails: EmailMessage[] = messageResults.map((res) => {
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
        }
      })

      // Already newest-first (Gmail default order for messages.list)
      this.lastFetchedAt = new Date()
      this.cachedData = { emails, unreadCount, authenticated: true }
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
        // callers don't keep serving pre-revocation data for the rest of the TTL —
        // the next poll re-evaluates and the panel reaches the Reconnect state.
        this.cachedData = null
        this.lastFetchedAt = null
      }
      throw new Error(isAuthErr ? 'AUTH_ERROR' : msg)
    }
  }

  /**
   * Drop the cached snapshot so the next getOrFetch re-fetches from Gmail.
   * Called by the triage route after a successful gmail modify (EM-03/04/05).
   * Mirrors the CR-02 auth-error path that already nulls these fields.
   */
  invalidate(): void {
    this.cachedData = null
    this.lastFetchedAt = null
  }

  /**
   * Return cached data if still fresh (within maxAgeMs), else call fetch().
   * Routes always call this — never fetch() directly.
   */
  async getOrFetch(maxAgeMs: number): Promise<EmailData> {
    const now = Date.now()
    if (
      this.cachedData !== null &&
      this.lastFetchedAt !== null &&
      now - this.lastFetchedAt.getTime() < maxAgeMs
    ) {
      return this.cachedData
    }
    return this.fetch()
  }
}

// Singleton — never re-instantiate per request or the in-memory cache is lost
export const emailProvider = new EmailProvider()
