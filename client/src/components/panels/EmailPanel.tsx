/**
 * EmailPanel — Gmail windowed unread email triage panel with local pinning.
 *
 * Consumes useEmail() (keyed on lastOpenedAt) and renders a time-windowed
 * unread email list per 04-UI-SPEC.md, with a pinned section at the top.
 *
 * Handles all 7 panel states:
 *   1. Loading (initial fetch, no data yet) — EmailSkeleton
 *   2. Refresh (data present, background refetch) — content at 60% opacity
 *   3. Connect (not authenticated, D-01) — ConnectBlock with /api/auth/google CTA
 *   4. Reconnect (AUTH_ERROR, D-02) — ReconnectBlock with /api/auth/google CTA
 *   5. Error (non-auth API failure) — ErrorBlock with Retry Connection
 *   6. Empty (authenticated, zero emails in window) — EmptyBlock "Inbox is clear"
 *   7. Populated — ScrollArea with pinned group (isPinned:true) + windowed list
 *
 * PanelShell is NEVER conditionally unmounted — state is handled via children.
 *
 * Security:
 *   T-04-17: sender/subject/snippet rendered as React text children only —
 *     no dangerouslySetInnerHTML anywhere (XSS prevention from untrusted email content).
 *   T-04-19: no tokens reach the browser; panel consumes PanelResponse JSON only.
 *   T-04-20: ReconnectBlock shown ONLY on AUTH_ERROR; generic errors show ErrorBlock.
 *   T-IE4-04: subject/snippet are wrapped text — still rendered as children, not HTML.
 *
 * Token discipline: CSS-variable tokens ONLY — no hex, no Tailwind color utilities.
 *   UI-REVIEW Pillar 3: 4/4 — all color values use var(--*) references.
 */
import { useState } from 'react'
import {
  Mail,
  MailOpen,
  AlertCircle,
  Archive,
  Tag,
  ChevronDown,
  Pin,
  PinOff,
} from 'lucide-react'
import {
  useEmail,
  useLabels,
  useArchiveEmail,
  useMarkEmailRead,
  useApplyLabel,
  usePinEmail,
} from '@/lib/api'
import type { EmailMessage } from '@/lib/api'
import { PanelShell } from './PanelShell'
import { EmailSkeleton } from './PanelSkeletons'
import { LabelPicker } from './LabelPicker'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'

// ─── Panel state blocks (non-populated) ─────────────────────────────────────

/** D-01: Not authenticated — show OAuth connect CTA */
function ConnectBlock() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--space-2)',
        textAlign: 'center',
        height: '100%',
      }}
    >
      <Mail
        style={{
          width: '16px',
          height: '16px',
          color: 'var(--muted-foreground)',
          flexShrink: 0,
        }}
        aria-hidden="true"
      />
      <p
        style={{
          fontSize: 'var(--text-body)',
          fontWeight: 400,
          color: 'var(--foreground)',
          margin: 0,
        }}
      >
        Connect Google to see your email
      </p>
      <Button
        variant="default"
        size="sm"
        onClick={() => {
          window.location.href = '/api/auth/google'
        }}
        aria-label="Connect Google account"
      >
        Connect Google Account
      </Button>
    </div>
  )
}

/** D-02: Token failure — show Reconnect CTA; triggered by AUTH_ERROR in response.error */
function ReconnectBlock() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--space-2)',
        textAlign: 'center',
        height: '100%',
      }}
    >
      <AlertCircle
        style={{
          width: '16px',
          height: '16px',
          color: 'var(--status-down)',
          flexShrink: 0,
        }}
        aria-hidden="true"
      />
      <p
        style={{
          fontSize: 'var(--text-body)',
          fontWeight: 400,
          color: 'var(--foreground)',
          margin: 0,
        }}
      >
        Google account disconnected
      </p>
      <p
        style={{
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
          margin: 0,
          maxWidth: '220px',
        }}
      >
        Your session expired or access was revoked. Reconnect to continue.
      </p>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          window.location.href = '/api/auth/google'
        }}
        aria-label="Reconnect Google account"
      >
        Reconnect Google
      </Button>
    </div>
  )
}

/** State 5: Non-auth error */
function ErrorBlock({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--space-2)',
        textAlign: 'center',
        height: '100%',
      }}
    >
      <AlertCircle
        style={{ width: '16px', height: '16px', color: 'var(--status-down)', flexShrink: 0 }}
        aria-hidden="true"
      />
      <p
        style={{
          fontSize: 'var(--text-body)',
          fontWeight: 400,
          color: 'var(--foreground)',
          margin: 0,
        }}
      >
        Could not load EMAIL
      </p>
      <p
        style={{
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
          margin: 0,
        }}
      >
        Check the backend is running, then retry.
      </p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Retry Connection
      </Button>
    </div>
  )
}

/** State 6: Authenticated + zero emails in window */
function EmptyBlock() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--space-2)',
        textAlign: 'center',
        height: '100%',
      }}
    >
      <MailOpen
        style={{ width: '16px', height: '16px', color: 'var(--muted-foreground)', flexShrink: 0 }}
        aria-hidden="true"
      />
      <p
        style={{
          fontSize: 'var(--text-body)',
          fontWeight: 400,
          color: 'var(--foreground)',
          margin: 0,
        }}
      >
        Inbox is clear
      </p>
      <p
        style={{
          fontSize: 'var(--text-label)',
          color: 'var(--muted-foreground)',
          margin: 0,
        }}
      >
        No unread emails right now.
      </p>
    </div>
  )
}

// ─── Time formatting ─────────────────────────────────────────────────────────

/**
 * Format an email's internalDate (milliseconds as string from Gmail API)
 * into a human-readable time chip per UI-SPEC:
 *   - Today: 12-hour format (e.g. "9:32 AM")
 *   - Yesterday: "Yesterday"
 *   - This week: day abbreviation ("Mon", "Tue"...)
 *   - Older: "Jun 12"
 *   - >12 months: "Jun 12, 2024"
 */
function formatEmailTime(internalDate: string): string {
  const ts = parseInt(internalDate, 10)
  if (!Number.isFinite(ts)) return ''
  const date = new Date(ts)
  const now = new Date()

  // Compare calendar dates (local time)
  const sameYear = date.getFullYear() === now.getFullYear()
  const daysDiff = Math.floor(
    (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24)
  )

  // Today: check if same calendar day
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear()

  if (isToday) {
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
  }

  if (daysDiff < 2) return 'Yesterday'
  if (daysDiff < 7) {
    return date.toLocaleDateString('en-US', { weekday: 'short' })
  }

  // Month + day
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
  if (!sameYear) opts.year = 'numeric'
  return date.toLocaleDateString('en-US', opts)
}

// ─── Sender name extraction ──────────────────────────────────────────────────

/**
 * Extract the display name from a Gmail "from" header (e.g. "Alice <alice@example.com>").
 * Falls back to the full string if no name/angle brackets found.
 */
function extractSenderName(from: string): string {
  const match = from.match(/^([^<]+)</)
  const raw = match ? match[1].trim() : (from.split('@')[0]?.trim() ?? from)
  // Strip a single pair of wrapping quotes from quoted display names
  // (e.g. "ANA (ALL NIPPON AIRWAYS)") while preserving inner apostrophes (DICK'S).
  return raw.replace(/^["'](.*)["']$/, '$1').trim()
}

/**
 * Decode HTML entities in untrusted Gmail text (snippets are HTML-escaped, so raw
 * `&#39;`/`&amp;` would otherwise render literally). Safe: the value is read as text
 * from a detached <textarea> and never injected into the live DOM (keeps T-04-17).
 */
function decodeHtmlEntities(s: string): string {
  if (!s) return s
  const el = document.createElement('textarea')
  el.innerHTML = s
  return el.value
}

// ─── Email row ───────────────────────────────────────────────────────────────

interface EmailRowProps {
  email: EmailMessage
  onArchive: () => void
  onMarkRead: () => void
  onApplyLabel: (labelId: string) => void
  onPin: () => void
  onUnpin: () => void
  labels: Array<{ id: string; name: string }>
}

function EmailRow({ email, onArchive, onMarkRead, onApplyLabel, onPin, onUnpin, labels }: EmailRowProps) {
  const [isHovered, setIsHovered] = useState(false)
  const [isFocused, setIsFocused] = useState(false)

  const senderName = extractSenderName(email.from)
  const timeChip = formatEmailTime(email.internalDate)
  const isUnread = email.isUnread
  const showActions = isHovered || isFocused

  const ariaLabel = `Email from ${senderName}: ${email.subject}, ${isUnread ? 'unread' : 'read'}${email.isPinned ? ', pinned' : ''}`

  return (
    <>
      <li
        aria-label={ariaLabel}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onFocus={() => setIsFocused(true)}
        onBlur={(e) => {
          // Only clear focus if focus has left the entire row container
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsFocused(false)
          }
        }}
        style={{
          position: 'relative',
          opacity: isUnread ? 1 : 0.85,
          backgroundColor: isHovered || isFocused ? 'var(--accent)' : 'transparent',
          transition: 'background 120ms ease-out',
          borderRadius: 'var(--radius-sm)',
          padding: 'var(--space-1) 0',
          cursor: 'default',
        }}
      >
        {/* Row line 1: unread dot + sender + time */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
          }}
        >
          {/* Unread dot — 6px circle; transparent spacer when read to keep alignment */}
          <span
            aria-hidden="true"
            style={{
              display: 'inline-block',
              width: '6px',
              height: '6px',
              borderRadius: 'var(--radius-full)',
              background: isUnread ? 'var(--primary)' : 'transparent',
              flexShrink: 0,
            }}
          />

          {/* Sender name — single-line (intended) */}
          <span
            style={{
              flex: '1 1 0',
              minWidth: 0,
              fontSize: 'var(--text-body)',
              fontWeight: isUnread ? 600 : 400,
              color: isUnread ? 'var(--foreground)' : 'var(--muted-foreground)',
              overflow: 'hidden',
              whiteSpace: 'nowrap',
              textOverflow: 'ellipsis',
              lineHeight: 1.3,
            }}
          >
            {senderName}
          </span>

          {/* Time chip */}
          <span
            style={{
              fontSize: 'var(--text-label)',
              fontWeight: 400,
              color: 'var(--muted-foreground)',
              flexShrink: 0,
              lineHeight: 1.3,
            }}
          >
            {timeChip}
          </span>
        </div>

        {/* Row lines 2+: subject (wrapping) then snippet (wrapping) below sender */}
        {/* R3: no white-space:nowrap, no overflow:hidden, no textOverflow:ellipsis on these */}
        <div
          style={{
            paddingLeft: 'calc(6px + var(--space-2))', // offset past unread dot (6px) + gap (--space-2)
            lineHeight: 1.4,
          }}
        >
          {/* Subject — wraps, clamped to 2 lines so rows stay compact (~4 fit). R3:
              text still WRAPS (no right-edge cut); clamp is vertical w/ bottom ellipsis. */}
          <span
            style={{
              display: '-webkit-box',
              WebkitBoxOrient: 'vertical',
              WebkitLineClamp: '2',
              overflow: 'hidden',
              fontSize: 'var(--text-body)',
              fontWeight: 400,
              color: isUnread ? 'var(--foreground)' : 'var(--muted-foreground)',
              wordBreak: 'break-word',
              overflowWrap: 'anywhere',
            }}
          >
            {decodeHtmlEntities(email.subject)}
          </span>
          {/* Snippet — wraps below subject, clamped to 2 lines for density. R3 */}
          {email.snippet && (
            <span
              style={{
                display: '-webkit-box',
                WebkitBoxOrient: 'vertical',
                WebkitLineClamp: '2',
                overflow: 'hidden',
                fontSize: 'var(--text-label)',
                color: 'var(--muted-foreground)',
                marginTop: 'var(--space-1)',
                wordBreak: 'break-word',
                overflowWrap: 'anywhere',
              }}
            >
              {decodeHtmlEntities(email.snippet)}
            </span>
          )}
        </div>

        {/* Action cluster — D-03: hidden by default, revealed on hover/focus-within.
            Absolute overlay (floating toolbar, center-right) so it reserves ZERO row
            height — rows collapse to sender+subject+snippet. opacity:0 (not display:none)
            keeps buttons tab-reachable; pointerEvents:none when hidden so they don't
            intercept clicks but Tab-focus still triggers the reveal (focus-within via
            parent onFocus above). */}
        <div
          style={{
            position: 'absolute',
            right: 'var(--space-2)',
            top: '50%',
            transform: 'translateY(-50%)',
            display: 'flex',
            gap: 'var(--space-1)',
            padding: 'var(--space-1)',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--popover)',
            border: '1px solid var(--border)',
            boxShadow: 'var(--shadow-panel)',
            opacity: showActions ? 1 : 0,
            pointerEvents: showActions ? 'auto' : 'none',
            transition: 'opacity 120ms ease-out',
          }}
        >
          {/* Archive button */}
          <Button
            variant="ghost"
            size="sm"
            onClick={onArchive}
            aria-label={`Archive email from ${senderName}`}
            style={{
              height: '24px',
              fontSize: 'var(--text-label)',
              color: 'var(--muted-foreground)',
              gap: 'var(--space-1)',
              paddingLeft: 'var(--space-2)',
              paddingRight: 'var(--space-2)',
            }}
          >
            <Archive
              style={{ width: '12px', height: '12px', flexShrink: 0 }}
              aria-hidden="true"
            />
            Archive
          </Button>

          {/* Mark read button — hidden for already-read emails */}
          {isUnread && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onMarkRead}
              aria-label={`Mark email from ${senderName} as read`}
              style={{
                height: '24px',
                fontSize: 'var(--text-label)',
                color: 'var(--muted-foreground)',
                gap: 'var(--space-1)',
                paddingLeft: 'var(--space-2)',
                paddingRight: 'var(--space-2)',
              }}
            >
              <MailOpen
                style={{ width: '12px', height: '12px', flexShrink: 0 }}
                aria-hidden="true"
              />
              Mark read
            </Button>
          )}

          {/* Pin / Unpin toggle — R2 */}
          {email.isPinned ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={onUnpin}
              aria-label={`Unpin email from ${senderName}`}
              style={{
                height: '24px',
                fontSize: 'var(--text-label)',
                color: 'var(--muted-foreground)',
                gap: 'var(--space-1)',
                paddingLeft: 'var(--space-2)',
                paddingRight: 'var(--space-2)',
              }}
            >
              <PinOff
                style={{ width: '12px', height: '12px', flexShrink: 0 }}
                aria-hidden="true"
              />
              Unpin
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={onPin}
              aria-label={`Pin email from ${senderName}`}
              style={{
                height: '24px',
                fontSize: 'var(--text-label)',
                color: 'var(--muted-foreground)',
                gap: 'var(--space-1)',
                paddingLeft: 'var(--space-2)',
                paddingRight: 'var(--space-2)',
              }}
            >
              <Pin
                style={{ width: '12px', height: '12px', flexShrink: 0 }}
                aria-hidden="true"
              />
              Pin
            </Button>
          )}

          {/* Label picker button via LabelPicker component */}
          <LabelPicker
            labels={labels}
            onSelect={onApplyLabel}
            senderName={senderName}
          />
        </div>
      </li>
      <Separator
        style={{
          background: 'var(--border)',
          flexShrink: 0,
        }}
      />
    </>
  )
}

// ─── Main component ──────────────────────────────────────────────────────────

export function EmailPanel() {
  const { data: resp, isLoading, isFetching, isError, refetch } = useEmail()
  const { data: labelsData } = useLabels()
  const { mutate: archiveEmail } = useArchiveEmail()
  const { mutate: markEmailRead } = useMarkEmailRead()
  const { mutate: applyLabel } = useApplyLabel()
  const { mutate: pinEmail } = usePinEmail()

  const emails = resp?.data?.emails ?? []
  const unreadCount = resp?.data?.unreadCount ?? 0
  const authenticated = resp?.data?.authenticated
  const lastFetchedAt = resp?.lastFetchedAt ?? null
  const responseError = resp?.error ?? null
  const labels = labelsData?.labels ?? []

  // Split into pinned and windowed groups (pinned comes from server already sorted to top,
  // but we re-partition on the client for section rendering)
  const pinnedEmails = emails.filter((e) => e.isPinned)
  const windowedEmails = emails.filter((e) => !e.isPinned)

  // Caption dot: --primary when unread > 0, --status-unknown when 0 (UI-SPEC)
  // Reconnect state uses --status-down; connect/loading/error use --status-unknown
  const statusDot: 'primary' | 'unknown' | 'down' =
    responseError === 'AUTH_ERROR'
      ? 'down'
      : unreadCount > 0 && authenticated
        ? 'primary'
        : 'unknown'

  // WR-02 pattern: base hasData on real populated flag
  const hasData = !isLoading && resp?.data != null && emails.length > 0
  const contentOpacity = isFetching && hasData ? 0.6 : 1

  // Overflow indicator: show when maxResults safety cap (100) is reached
  const MAX_RESULTS_CAP = 100
  const showOverflow = emails.length >= MAX_RESULTS_CAP

  // D-08: unread badge in PanelShell header, right of h2, left of refresh button.
  // Hidden when count = 0 or not authenticated (loading/connect/reconnect/error states).
  // unreadCount is now the windowed count from the provider (pinned-but-read excluded).
  const headerBadge =
    unreadCount > 0 && authenticated ? (
      <Badge
        aria-label={`${unreadCount} unread emails`}
        style={{
          fontSize: 'var(--text-label)',
          fontWeight: 400,
          padding: 'var(--space-1) var(--space-2)',
          borderRadius: 'var(--radius-sm)',
          background: 'color-mix(in oklch, var(--primary) 20%, transparent)',
          color: 'var(--primary)',
          border: '1px solid color-mix(in oklch, var(--primary) 30%, transparent)',
          flexShrink: 0,
          lineHeight: 1,
        }}
      >
        {unreadCount}
      </Badge>
    ) : undefined

  return (
    <PanelShell
      name="EMAIL"
      Icon={Mail}
      refreshLabel="Refresh EMAIL"
      isLoading={isLoading}
      isFetching={isFetching}
      onRefresh={() => refetch()}
      lastFetchedAt={lastFetchedAt}
      statusDot={statusDot}
      headerBadge={headerBadge}
    >
      {/* State 1: Initial load — show skeleton */}
      {isLoading ? (
        <EmailSkeleton />
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            transition: 'opacity 150ms ease-out',
            opacity: contentOpacity,
          }}
        >
          {/* State 3: Connect — not authenticated (D-01) */}
          {authenticated === false ? (
            <ConnectBlock />
          ) : /* State 4: Reconnect — AUTH_ERROR (D-02, T-04-20) */
          responseError === 'AUTH_ERROR' ? (
            <ReconnectBlock />
          ) : /* State 5: Error (non-auth) */
          isError || (responseError && responseError !== 'AUTH_ERROR') ? (
            <ErrorBlock onRetry={() => refetch()} />
          ) : /* State 6: Empty — authenticated, no emails in window */
          emails.length === 0 ? (
            <EmptyBlock />
          ) : (
            /* State 7: Populated — pinned section + windowed email list */
            <ScrollArea
              aria-label="Email list"
              hideScrollbar
              style={{ flex: 1, minHeight: 0 }}
            >
              <ul
                role="list"
                style={{
                  listStyle: 'none',
                  padding: 0,
                  margin: 0,
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                {/* Pinned section — R2: always at top; shows even when read or old */}
                {pinnedEmails.length > 0 && (
                  <>
                    {/* Pinned section label */}
                    <li
                      aria-hidden="true"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 'var(--space-1)',
                        padding: 'var(--space-1) 0',
                        color: 'var(--muted-foreground)',
                        fontSize: 'var(--text-label)',
                        fontWeight: 500,
                      }}
                    >
                      <Pin
                        style={{ width: '10px', height: '10px', flexShrink: 0 }}
                        aria-hidden="true"
                      />
                      <span>Pinned</span>
                    </li>
                    {pinnedEmails.map((email) => (
                      <EmailRow
                        key={email.id}
                        email={email}
                        onArchive={() => archiveEmail(email.id)}
                        onMarkRead={() => markEmailRead(email.id)}
                        onApplyLabel={(labelId) =>
                          applyLabel({ messageId: email.id, labelId })
                        }
                        onPin={() => pinEmail({ id: email.id, pinned: true })}
                        onUnpin={() => pinEmail({ id: email.id, pinned: false })}
                        labels={labels}
                      />
                    ))}
                    {/* Separator between pinned and windowed sections */}
                    {windowedEmails.length > 0 && (
                      <li
                        aria-hidden="true"
                        style={{
                          padding: 'var(--space-1) 0',
                          color: 'var(--muted-foreground)',
                          fontSize: 'var(--text-label)',
                          fontWeight: 500,
                        }}
                      >
                        Recent
                      </li>
                    )}
                  </>
                )}

                {/* Windowed unread emails */}
                {windowedEmails.map((email) => (
                  <EmailRow
                    key={email.id}
                    email={email}
                    onArchive={() => archiveEmail(email.id)}
                    onMarkRead={() => markEmailRead(email.id)}
                    onApplyLabel={(labelId) =>
                      applyLabel({ messageId: email.id, labelId })
                    }
                    onPin={() => pinEmail({ id: email.id, pinned: true })}
                    onUnpin={() => pinEmail({ id: email.id, pinned: false })}
                    labels={labels}
                  />
                ))}
              </ul>

              {/* Overflow footer — shown only when 100-email safety cap is hit */}
              {showOverflow && (
                <p
                  style={{
                    fontSize: 'var(--text-label)',
                    color: 'var(--muted-foreground)',
                    textAlign: 'center',
                    margin: 'var(--space-2) 0 0 0',
                    paddingBottom: 'var(--space-1)',
                  }}
                >
                  Showing {MAX_RESULTS_CAP} — open Gmail to see more
                </p>
              )}
            </ScrollArea>
          )}
        </div>
      )}
    </PanelShell>
  )
}
