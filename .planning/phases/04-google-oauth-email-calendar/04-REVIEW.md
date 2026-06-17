---
phase: 04-google-oauth-email-calendar
reviewed: 2026-06-17T00:00:00Z
depth: standard
files_reviewed: 19
files_reviewed_list:
  - server/auth/oauth.ts
  - server/auth/routes.ts
  - server/providers/email.ts
  - server/providers/calendar.ts
  - server/routes/email.ts
  - server/routes/email-modify.ts
  - server/routes/calendar.ts
  - server/routes/labels.ts
  - server/app.ts
  - server/db/schema.ts
  - server/db/client.ts
  - server/db/migrate.ts
  - server/index.ts
  - server/config/schemas.ts
  - client/src/lib/api.ts
  - client/src/components/panels/EmailPanel.tsx
  - client/src/components/panels/CalendarPanel.tsx
  - client/src/components/panels/LabelPicker.tsx
  - client/src/components/layout/DashboardGrid.tsx
findings:
  critical: 2
  warning: 7
  info: 4
  total: 13
status: issues_found
---

# Phase 4: Code Review Report

**Reviewed:** 2026-06-17
**Depth:** standard
**Files Reviewed:** 19
**Status:** issues_found

## Summary

Reviewed the Google OAuth + Email + Calendar phase against the project's highest-security
bar. The secret-handling architecture is largely correct: the refresh token lives only in
the macOS Keychain, the access token + expiry live in SQLite, the BFF boundary keeps tokens
server-side, the `on('tokens')` handler correctly guards against nulling the refresh token,
and no token is logged or returned to the browser. Untrusted email/calendar content renders
exclusively through React text children — no `dangerouslySetInnerHTML` anywhere. CSRF state
omission is documented and acceptable per the single-user localhost threat model.

However, two correctness defects rise to BLOCKER: the OAuth callback executes the token
exchange with no error handling (an `invalid_grant`/network failure produces an unhandled
promise rejection and a raw 500 with a stack trace instead of redirecting the user back to a
recoverable state), and the calendar mutation-free providers cache an `authenticated:true`
result that masks a revoked-token transition because `isAuthenticated()` only checks Keychain
presence, not validity. Several WARNING-level issues affect robustness: stale provider caches
served after auth errors, the mark-read optimistic update desyncs `unreadCount` from the
server's label-derived count, and the apply-label mutation does an unnecessary cache cancel
with no optimistic effect.

## Critical Issues

### CR-01: OAuth callback has no error handling on token exchange — unhandled rejection + raw 500 on any failure

**File:** `server/auth/routes.ts:62-101`
**Issue:** `client.getToken(code)` is awaited with no try/catch. Google returns errors for
expired/replayed authorization codes (`invalid_grant`), clock skew, network failures, or a
misconfigured client secret. Any of these throws, producing an unhandled promise rejection in
the route handler. Hono will surface a bare 500 to the browser with the error message (which
for googleapis can include request/response detail), and the user is stranded on the callback
URL with no path back to the Connect/Reconnect state. This is the single most likely real
failure in the whole OAuth flow (auth codes are single-use and short-lived) and it is
completely unhandled. It also leaks the underlying error text to the browser, violating the
BFF posture this phase is built around.

**Fix:**
```ts
authRoute.get('/api/auth/callback', async (c) => {
  const code = c.req.query('code')
  if (!code) {
    return c.json({ error: 'Missing code' }, 400)
  }

  let tokens
  try {
    const client = createOAuth2Client()
    ;({ tokens } = await client.getToken(code))
  } catch (err) {
    // Never leak googleapis error detail to the browser; log type only.
    console.error('[dailydash] OAuth token exchange failed:', err instanceof Error ? err.name : 'unknown')
    // Redirect back to the app so the panel renders Connect/Reconnect, not a raw 500.
    return c.redirect('http://localhost:5173?authError=1')
  }

  // ... existing keychain + sqlite persistence ...
  return c.redirect('http://localhost:5173')
})
```

### CR-02: Revoked/expired token is masked by `isAuthenticated()` + stale provider cache → panel never reaches Reconnect

**File:** `server/auth/oauth.ts:162-169`, `server/providers/email.ts:67-147`, `server/providers/calendar.ts:72-183`
**Issue:** `isAuthenticated()` returns true whenever *any* string exists in the Keychain — it
never validates the token. When Google revokes the refresh token (user revokes access, or it
expires after inactivity), the Keychain entry still holds the now-dead token, so
`isAuthenticated()` keeps returning true. The provider then proceeds to the API call, which
throws `invalid_grant`, correctly classified to `AUTH_ERROR`. So far acceptable. But the
providers cache only on the *success* path (`this.cachedData = ...`), and `getOrFetch()`
returns `this.cachedData` whenever it is fresh. The combination produces a concrete data-loss-
of-signal bug: after a successful fetch, `cachedData.authenticated === true` is served for the
full TTL (5 min email / 10 min calendar) even if the token is revoked mid-window — every
`getOrFetch` inside the window returns the stale authenticated snapshot and never re-hits the
API, so the panel shows stale inbox/calendar data and the Reconnect state is suppressed until
the cache expires. Worse, once a fetch *does* throw `AUTH_ERROR`, the route returns
`error: 'AUTH_ERROR'` but `lastFetchedAt` is taken from the provider, and the next poll will
again try `fetch()` (cache was never updated to an error state) — acceptable — but the stale
`cachedData` from before revocation is still resident and would be returned by any concurrent
`getOrFetch` call that races ahead of the failing one. The provider has no notion of a failed
fetch invalidating its cache.

**Fix:** Invalidate the cache on `AUTH_ERROR` so the next caller re-evaluates instead of
serving a pre-revocation authenticated snapshot, and treat a thrown auth error as
authoritative:
```ts
} catch (err) {
  const msg = err instanceof Error ? err.message : String(err)
  const isAuthErr =
    msg.includes('invalid_grant') ||
    msg.includes('Token has been expired') ||
    (err as { status?: number }).status === 401
  if (isAuthErr) {
    // Drop the stale authenticated snapshot so subsequent polls don't serve it.
    this.cachedData = null
    this.lastFetchedAt = null
  }
  throw new Error(isAuthErr ? 'AUTH_ERROR' : msg)
}
```

## Warnings

### WR-01: `createOAuth2Client()` called per-request in auth/labels/modify routes — breaks the singleton auto-refresh contract

**File:** `server/auth/routes.ts:43,68`, and indirectly the design split with `getOAuth2Client()`
**Issue:** `oauth.ts` documents (lines 87-88) "Never call `createOAuth2Client()` per-request —
that loses the singleton's cached credentials and breaks auto-refresh." The callback at
`routes.ts:68` does exactly that, calling `createOAuth2Client()` fresh. For the callback path
this is arguably fine (it has the auth code, not a refresh token), but it means the freshly
exchanged tokens are persisted to Keychain/SQLite manually and the long-lived singleton
(`_client`) is never told about them. If the singleton was already initialized (e.g. a
provider ran first and cached `_client` with no refresh token), it will retain its stale empty
credentials until the next process restart, and `getOrFetch` will keep short-circuiting to
`authenticated:false` even though the user just authenticated. The singleton is only seeded
once on first call and has no re-seed path.

**Fix:** After persisting tokens in the callback, reset/re-seed the singleton so subsequent
provider calls pick up the new refresh token without a process restart — e.g. export a
`reseedOAuth2Client()` that calls `_resetOAuth2ClientForTesting()`-equivalent reset then
`await getOAuth2Client()`, and invoke it at the end of the callback after the Keychain write.

### WR-02: mark-read optimistic update decrements `unreadCount`, but server count comes from the INBOX label — guaranteed desync on settle

**File:** `client/src/lib/api.ts:419-455`
**Issue:** `useMarkEmailRead` optimistically does `unreadCount: Math.max(0, old.data.unreadCount - 1)`.
The server's `unreadCount` is `labels.get(INBOX).messagesUnread` (the *true* count, independent
of the 25-row display cap — email.ts:78-79). When the true count is > 25, marking one of the
visible 25 read decrements the displayed badge by 1, but on `onSettled` re-fetch the server
returns the label count minus 1 anyway (correct) — so usually consistent. The real defect is
that for a user with, say, 200 unread, the optimistic badge shows 199 instantly, but the row
also flips to read and stays in the list; the next visible item is not pulled up from the
overflow. This is a UX inconsistency rather than data loss, but the optimistic decrement of a
count that the client cannot authoritatively derive (it only has 25 of N rows) means the badge
can drift from the server count across rapid successive mark-reads before any settle completes.

**Fix:** Either do not optimistically touch `unreadCount` (let the badge update on settle), or
gate the optimistic decrement on the message actually being unread in the cache to avoid
double-decrement on repeated clicks:
```ts
const wasUnread = old.data.emails.find((e) => e.id === messageId)?.isUnread
unreadCount: wasUnread ? Math.max(0, old.data.unreadCount - 1) : old.data.unreadCount,
```

### WR-03: email/calendar/label mutations + GET routes never check `res.ok`; mutation `mutationFn` returns a non-rejecting fetch

**File:** `client/src/lib/api.ts:380-413, 419-455, 461-484`
**Issue:** The three mutation `mutationFn`s return `fetch(...)` directly without checking
`res.ok`. `fetch` only rejects on network failure — a 400 (invalid body), 500 (Gmail API
error from the route), or auth failure resolves successfully. TanStack Query therefore treats
a server-side modify failure as a *success*: `onError` never fires, the optimistic removal/flip
is never rolled back, and `onSettled` invalidates — so the row reappears on the next fetch with
no error shown to the user. The archive case is the worst: the user sees the email vanish, the
server rejected the archive, and the email silently returns on the next 5-min poll with no
indication anything failed.

**Fix:** Make the mutationFn throw on non-ok so `onError` rollback fires:
```ts
mutationFn: async (messageId: string) => {
  const res = await fetch('/api/email/modify', { /* ... */ })
  if (!res.ok) throw new Error(`Modify failed: ${res.status}`)
  return res.json()
},
```

### WR-04: `useApplyLabel.onMutate` cancels the email query and snapshots, but performs no optimistic mutation — pointless cache churn + risk

**File:** `client/src/lib/api.ts:461-484`
**Issue:** `onMutate` calls `cancelQueries({ queryKey: ['email'] })` and snapshots `previous`,
but never mutates the cache (apply-label has "no visible row change" per the doc comment). The
`cancelQueries` aborts any in-flight email refetch for no benefit, and the snapshot/rollback in
`onError` restores a cache that was never changed — a no-op that can actually *revert*
unrelated optimistic state from a concurrent archive/mark-read mutation if they interleave
(the `previous` snapshot here predates the other mutation's optimistic write, and restoring it
on this mutation's error would clobber the other's pending change).

**Fix:** Drop the cancel/snapshot/rollback entirely for apply-label since there is no
optimistic write to protect; keep only `onSettled` invalidation. If a rollback is ever needed,
scope it to the specific field this mutation changes.

### WR-05: `labels.ts` and `email-modify.ts` swallow auth errors as generic 500 — no AUTH_ERROR classification

**File:** `server/routes/labels.ts:24-26`, `server/routes/email-modify.ts:83-86`
**Issue:** Both routes catch and return `err.message` verbatim with status 500. When the token
is revoked, a `apply-label` modify or a `labels.list` call throws `invalid_grant`/401, but
neither route classifies it as `AUTH_ERROR` (unlike the email/calendar providers). The client
receives a raw 500 with the googleapis error string in the body. This both (a) leaks Gmail API
error detail to the browser, contradicting the BFF stance, and (b) gives the panel no way to
render Reconnect for a label/modify failure. The `email-modify` 500 message is the more
sensitive leak since it surfaces the raw provider error to the client.

**Fix:** Classify auth errors the same way the providers do and return a sanitized
`{ error: 'AUTH_ERROR' }` (or a generic message) instead of the raw `err.message`; never echo
`err.message` to the client for these Google-backed routes.

### WR-06: Calendar all-day event detection breaks for multi-day all-day events spanning across today

**File:** `server/providers/calendar.ts:124-135`
**Issue:** `isAllDay = Boolean(event.start?.date && !event.start?.dateTime)` is correct for
single all-day events. But `events.list` with `timeMin`/`timeMax` set to today's local
midnight window will also return multi-day all-day events (e.g. a 3-day conference) that
*overlap* today. Those are correctly flagged all-day and pinned. The subtler issue is the
`timeMin`/`timeMax` computation: `new Date(y, m, d).toISOString()` converts *local* midnight to
a UTC ISO string, which is correct, but Google Calendar treats all-day event boundaries in the
calendar's own timezone, not the server's. For a user whose calendar timezone differs from the
server's local timezone, an all-day event for "tomorrow" in the calendar tz can fall inside the
server's today window (or vice-versa), causing all-day events to appear on the wrong day. The
declined-filter and timed-event logic are correct; this is specifically an all-day/timezone-
boundary edge case.

**Fix:** Pass an explicit `timeZone` to `events.list` matching the user's calendar timezone (or
read it from config), and compute the today window in that timezone rather than the server's
process-local timezone.

### WR-07: `id` fallback `${calendarId}-${Math.random()}` produces unstable React keys across refetches

**File:** `server/providers/calendar.ts:127`
**Issue:** When a calendar event has no `id` (rare, but possible for some imported/holiday
calendars), the provider generates `${calendarId}-${Math.random()}`. This id is sent to the
client and used as the React `key` in `CalendarPanel` (key={event.id}). Because it is random
and recomputed on every server fetch, the same logical event gets a new key on each 10-min
poll, forcing React to unmount/remount the row (defeating the "no entrance replay on refetch"
goal noted in DashboardGrid) and discarding any row-local state. A random id also is not stable
within a single response if the same event appears in two configured calendars.

**Fix:** Derive a deterministic fallback key from stable event fields, e.g.
`${calendarId}-${event.start?.dateTime ?? event.start?.date ?? ''}-${event.summary ?? ''}`,
or fall back to the array index within the calendar. Avoid `Math.random()` for anything that
becomes a React key.

## Info

### IN-01: Unused imports in EmailPanel and LabelPicker

**File:** `client/src/components/panels/EmailPanel.tsx:28-29`, `client/src/components/panels/LabelPicker.tsx:21`
**Issue:** `EmailPanel` imports `Tag` and `ChevronDown` from lucide-react but uses neither
directly (they live in `LabelPicker`). `LabelPicker` imports `ChevronDown` and uses it; verify
`Tag` usage — it is used. The `EmailPanel` `Tag`/`ChevronDown` imports are dead.
**Fix:** Remove the unused `Tag` and `ChevronDown` imports from `EmailPanel.tsx`.

### IN-02: Magic-number cache TTLs duplicated as literals across routes and hooks

**File:** `server/routes/email.ts:27`, `server/routes/calendar.ts:17`, `client/src/lib/api.ts:356,552`
**Issue:** `300_000` / `600_000` TTLs and the corresponding `refetchInterval`/`staleTime`
literals are repeated in both server routes and client hooks with no shared constant. A future
change to the email poll cadence requires edits in at least two places that can silently drift.
**Fix:** Extract named constants (e.g. `EMAIL_TTL_MS = 300_000`) co-located with each panel and
reference them from both the route and the comment, so the contract is single-sourced.

### IN-03: `extractSenderName` fallback can return an empty string for malformed `From` headers

**File:** `client/src/components/panels/EmailPanel.tsx:292-296`
**Issue:** For a `from` value with no angle brackets and no `@` (e.g. an empty or malformed
header), `from.split('@')[0]?.trim() ?? from` returns the trimmed whole string, which could be
empty. The row then renders a blank sender. Low impact (cosmetic), but worth a final fallback.
**Fix:** `return name || from || '(unknown sender)'` after computing the candidate.

### IN-04: `migrate.ts` resolves migrations via `join(fileURLToPath(import.meta.url), '..', 'migrations')` — fragile if file moves or is bundled

**File:** `server/db/migrate.ts:15`
**Issue:** `fileURLToPath(import.meta.url)` returns the *file* path, and `join(file, '..',
'migrations')` happens to resolve to the sibling `migrations/` dir because `..` pops the
filename. This works for tsx and plain compiled JS where the file stays next to `migrations/`,
but it is non-obvious and breaks under any bundling step that relocates the entry file away
from the migrations folder. The migration SQL itself is correct (single `google_tokens`
table, matches the Drizzle schema).
**Fix:** Use `path.dirname(fileURLToPath(import.meta.url))` for clarity:
`join(dirname(fileURLToPath(import.meta.url)), 'migrations')`, and document that migrations are
expected to ship alongside the compiled output.

---

_Reviewed: 2026-06-17_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
