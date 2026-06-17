# Phase 4: Google OAuth + Email + Calendar — Research

**Researched:** 2026-06-17
**Domain:** Google OAuth 2.0, Gmail API v1, Google Calendar API v3, macOS Keychain via NAPI-RS, SQLite token storage, TanStack Query mutations
**Confidence:** HIGH (core OAuth/Gmail/Calendar API) | MEDIUM (keyring-node package name discrepancy — see audit)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** First-run consent is triggered by a "Connect Google" CTA in the Email and Calendar panels' empty state — both panels render their normal shell with a connect button until authenticated. No separate setup screen, no auto-redirect.
- **D-02:** On token expiry / refresh failure / revoked access, the affected panel shows a panel-local error state with a "Reconnect" button; the rest of the dashboard keeps working.
- **D-03:** Triage actions (archive / mark-read / apply-label) are hover-reveal icon buttons on each email row — visible on hover, and on keyboard focus for accessibility.
- **D-04:** Actions use optimistic update + rollback on failure (TanStack Query mutations).
- **D-05:** Label application offers all of the user's Gmail labels in a searchable picker (fetched via the labels API, cacheable).
- **D-06:** Archive and mark-read apply immediately, with no undo toast and no confirm dialog.
- **D-07:** Claude email summarization is DEFERRED — NOT in this phase.
- **D-08:** The Email panel shows the most recent ~25 unread emails, newest first. The total unread count reflects the true number even when more than 25 exist.
- **D-09:** Declined events are hidden. All-day events render pinned at the top, then timed events in chronological order. "Today" = local midnight-to-midnight.
- **D-10:** Event start times use 12-hour format (e.g., `9:30 AM`).

### Claude's Discretion
- Backend `PanelProvider` + Hono `PanelResponse` route structure for email/calendar (mirror the Phase 2–3 provider/route pattern).
- OAuth implementation mechanics: `googleapis` `OAuth2Client`, the exact localhost redirect URI, the auth-callback route, and the connect/exchange flow.
- Token storage mechanics per CLAUDE.md: refresh token in macOS keychain via `keyring-node`; access token + `token_expiry_ts` in SQLite. Background refresh scheduling (node-cron vs on-demand-on-expiry) is planner's call.
- Per-panel poll cadence (CLAUDE.md suggests email ~5 min, calendar ~10 min).
- In-progress-event highlight, exact label-picker affordance, snippet length/truncation, unread visual emphasis, and loading/error/empty copy.
- Exact scopes are fixed by constraints: Gmail `modify`, Calendar `readonly`.

### Deferred Ideas (OUT OF SCOPE)
- Claude email summarization (per-email or digest)
- Email composing/sending
- Undo toast / confirm dialogs for triage
- Configured label subset
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| AUTH-01 | User completes a one-time Google OAuth flow on localhost granting Gmail (modify) and Calendar (read) access | §OAuth Flow section — OAuth2Client, generateAuthUrl, callback route, getToken exchange |
| AUTH-02 | OAuth access tokens refresh automatically so the user stays connected without re-authenticating each session | §Token Lifecycle — setCredentials with stored refresh_token, googleapis auto-refresh, on('tokens') handler |
| EM-01 | User sees a list of unread inbox emails with sender, subject, and snippet | §Gmail API section — messages.list(q=is:unread in:inbox), messages.get(METADATA format), snippet field |
| EM-02 | User sees the unread inbox count | §Gmail API — labels.get(INBOX).messagesUnread for true count |
| EM-03 | User can archive an email from the dashboard | §Gmail Modify Operations — messages.modify removeLabelIds: ['INBOX'] |
| EM-04 | User can mark an email as read from the dashboard | §Gmail Modify Operations — messages.modify removeLabelIds: ['UNREAD'] |
| EM-05 | User can apply a Gmail label to an email from the dashboard | §Gmail Modify Operations — messages.modify addLabelIds, labels.list for picker |
| CL-01 | User sees today's Google Calendar events in time order with start time and title | §Calendar API — events.list with timeMin/timeMax, singleEvents, orderBy startTime, declined filter |
</phase_requirements>

---

## Summary

Phase 4 implements the Google OAuth flow and wires two new panels (Email, Calendar) into the existing provider/route/hook/component architecture established in Phases 1–3. The fundamental pattern mirrors `UptimeProvider`/`uptimeRoute`/`useUptime`/`UptimePanel` — the primary new territory is (a) the OAuth handshake itself and (b) the token storage split (refresh token in macOS Keychain, access token metadata in SQLite).

The critical risk is the OAuth consent screen publishing status. The owner uses a personal Gmail account (not Google Workspace), which means the "Internal" user type is unavailable. However, because this is a single-user personal app, Google permits operation without formal verification — users just click through the "unverified app" warning, which is acceptable for self-use. The refresh-token 7-day expiry applies ONLY to apps in "Testing" publishing status — publishing to "In Production" lifts this restriction. This is a one-click action in Cloud Console and is a prerequisite before first token storage.

The second important finding is a package name discrepancy: CLAUDE.md references `keyring-node` v1.0.1, but that npm package is an unrelated package (SQLite/Sequelize tool) published by an unknown maintainer. The actual keytar-compatible macOS Keychain library from `github.com/Brooooooklyn/keyring-node` is published on npm as `@napi-rs/keyring`. The planner must use `@napi-rs/keyring` as the install target, not `keyring-node`.

**Primary recommendation:** Implement OAuth as a "Web Application" client type in Google Cloud Console with `http://localhost:4000/api/auth/callback` as the redirect URI; use `@napi-rs/keyring` (not `keyring-node`) for macOS Keychain; store access token + expiry in a new SQLite table via Drizzle; implement Gmail email fetch as list → parallel METADATA get (Promise.all, 25 messages max); use labels.get(INBOX).messagesUnread for the true unread count; implement TanStack Query mutations with onMutate/onError/onSettled for optimistic triage.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| OAuth consent redirect | Backend (Hono) | — | Secrets never reach browser. GET /api/auth/google redirects to Google consent screen |
| OAuth callback code exchange | Backend (Hono) | — | Code exchange requires client_secret — server-only |
| Refresh token storage | Backend (macOS Keychain) | — | Long-lived secret; must survive process restart |
| Access token storage | Backend (SQLite) | — | Short-lived (1h), query-able, survives restart |
| Automatic token refresh | Backend (googleapis) | — | googleapis auto-refreshes before API calls using stored refresh_token |
| Connect/Reconnect CTA | Frontend (React) | — | Renders in Email/Calendar panel empty states; navigates to /api/auth/google |
| Gmail unread list | Backend (Hono provider) | — | BFF pattern — API key never in browser |
| Gmail unread count | Backend (Hono provider) | — | via labels.get(INBOX).messagesUnread |
| Gmail triage mutations | Backend (Hono) + Frontend (TanStack Query) | — | Backend: messages.modify; Frontend: optimistic update + rollback |
| Label picker data | Backend (Hono) | Frontend (TanStack Query cache) | labels.list cacheable; render in Popover+Command |
| Calendar events | Backend (Hono provider) | — | BFF pattern; events.list filtered to today |
| Auth error detection | Backend (Hono) | Frontend (panel reconnect state) | Backend detects 401/invalid_grant; frontend renders reconnect UI |
| "In Progress" event highlight | Frontend (React) | — | Client-side time comparison on each render |

---

## Standard Stack

### Core (all locked in CLAUDE.md)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `googleapis` | 173.0.0 | Gmail v1 + Calendar v3 + OAuth2Client | Official Google Node.js client; handles OAuth2 code exchange, auto-refresh, typed API methods |
| `@napi-rs/keyring` | 1.3.0 | macOS Keychain access for refresh token | keytar-compatible NAPI-RS binding to keyring-rs Rust library; maintained successor to deprecated keytar; see CRITICAL NOTE below |
| `better-sqlite3` | 12.11.1 | SQLite driver for token metadata table | Synchronous, file-backed, zero-overhead; correct for local-only app |
| `drizzle-orm` | 0.45.2 | Type-safe schema + query builder over better-sqlite3 | Phase 4 introduces first DB table (google_tokens); Drizzle gives schema safety |
| `drizzle-kit` | 0.31.10 | Migration CLI for Drizzle schema | `drizzle-kit generate` + `drizzle-kit migrate` from schema file |
| `node-cron` | 4.2.1 | Background token pre-warming (optional) | Available per CLAUDE.md; planner may use for proactive token refresh, or use on-demand-on-expiry strategy |

> **CRITICAL NOTE on `keyring-node` vs `@napi-rs/keyring`:**
> CLAUDE.md references `keyring-node` v1.0.1 as the keytar replacement. However, `keyring-node@1.0.1` on npm is a **completely different package** — a Sequelize/encryption tool published by a single unknown maintainer (`maoxoo`), with no relation to macOS Keychain. The actual library from `github.com/Brooooooklyn/keyring-node` (the 100%-keytar-compatible NAPI-RS Keychain binding) is published on npm as **`@napi-rs/keyring`** (current version 1.3.0). The planner MUST install `@napi-rs/keyring`, not `keyring-node`. See Package Legitimacy Audit.

### Supporting (client-side, new shadcn components)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| shadcn `popover` | CLI-installed | Container for label picker | Required for D-05 label picker; not installed in Phase 1 |
| shadcn `command` | CLI-installed | Searchable combobox inside popover | Required for D-05 label picker; not installed in Phase 1 |

### Already Installed (no new install needed)
| Library | Version | Purpose |
|---------|---------|---------|
| `@tanstack/react-query` | 5.101.0 | `useMutation` for optimistic triage + `useQuery` for email/calendar hooks |
| `hono` | 4.12.25 | Backend routes |
| `zod` | 4.4.3 | Request/response schema validation |

**Installation (server — to be run from repo root):**
```bash
npm install --prefix server googleapis better-sqlite3 drizzle-orm @napi-rs/keyring
npm install --prefix server --save-dev drizzle-kit @types/better-sqlite3
```

**New shadcn components (client):**
```bash
npx shadcn@latest add popover command
```

> **Version verification:** All versions above confirmed via `npm view <pkg> version` during this research session. `googleapis@173.0.0`, `@napi-rs/keyring@1.3.0` (note: CLAUDE.md says 1.0.1 but that is `keyring-node` — wrong package; `@napi-rs/keyring` is at 1.3.0), `better-sqlite3@12.11.1`, `drizzle-orm@0.45.2`, `drizzle-kit@0.31.10`, `node-cron@4.2.1`. [VERIFIED: npm registry]

---

## Package Legitimacy Audit

| Package | Registry | Age | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-------------|-----------|-------------|
| `googleapis` | npm | ~10 yrs | github.com/googleapis/google-api-nodejs-client | N/A (official Google) | Approved |
| `@napi-rs/keyring` | npm | ~3 yrs (2023-02) | github.com/Brooooooklyn/keyring-node | N/A | Approved |
| `better-sqlite3` | npm | ~8 yrs | github.com/WiseLibs/better-sqlite3 | N/A | Approved |
| `drizzle-orm` | npm | ~4 yrs | github.com/drizzle-team/drizzle-orm | N/A | Approved |
| `drizzle-kit` | npm | ~4 yrs | github.com/drizzle-team/drizzle-orm | N/A | Approved |
| `node-cron` | npm | ~9 yrs | github.com/merencia/node-cron | N/A | Approved (already in CLAUDE.md) |
| `keyring-node` | npm | ~1 yr | NONE — Sequelize/encryption, unrelated maintainer | SUSPICIOUS | **REMOVED — use `@napi-rs/keyring` instead** |

**slopcheck status:** slopcheck could not be installed in this environment. Packages were evaluated manually against official documentation, repository legitimacy, and age/maintainer signals.

**Packages removed:** `keyring-node@1.0.1` — this is NOT the keytar replacement described in CLAUDE.md. It is an unrelated package by an unknown maintainer. The correct install is `@napi-rs/keyring`. [VERIFIED: npm registry + github.com/Brooooooklyn/keyring-node README]

**Packages flagged as suspicious:** none (after removing `keyring-node`).

**No postinstall scripts found** for googleapis, @napi-rs/keyring, drizzle-orm, drizzle-kit. `better-sqlite3` has a native binding build step (node-gyp) but this is well-known and expected for a native module.

---

## Architecture Patterns

### System Architecture Diagram

```
Browser                        Hono Backend (localhost:4000)          External
─────────                      ────────────────────────────────        ────────
[EmailPanel]  ─GET /api/email──►  emailRoute → emailProvider
  (Connect   ◄── PanelResponse ─── (reads access_token from SQLite;   Google Gmail API v1
   / Data /                          calls googleapis if token valid    (api.gmail.com)
   Reconnect)                         or refreshes via OAuth2Client) ──────────────────►
                                                                       Google Calendar API v3
[CalendarPanel]  ─GET /api/calendar──► calendarRoute → calendarProvider

[EmailPanel]    ─POST /api/email/modify──► emailModifyRoute
  (Archive/       ◄── 200 OK ────────────  (calls gmail.messages.modify)
   MarkRead/
   Label)

[EmailPanel]  ─GET /api/auth/google──────► authRoute.generate()
  "Connect         ◄── 302 to accounts.google.com/o/oauth2/v2/auth
   Google"         (User sees Google consent screen)
                                    accounts.google.com ──► GET /api/auth/callback?code=...
                              authRoute.callback()
                              • getToken(code) → {access_token, refresh_token, expiry_date}
                              • setPassword('dailydash', 'google-refresh-token', refresh_token)
                              • db INSERT google_tokens (access_token, token_expiry_ts)
                              • redirect → http://localhost:5173 (frontend)

Token Refresh (automatic inside googleapis):
emailProvider.fetch() → oauth2Client.setCredentials({refresh_token}) → API call
googleapis detects expiry → POST /oauth2/v4/token → new access_token
oauth2Client.on('tokens') → db UPDATE google_tokens (new access_token, new expiry)
```

### Recommended Project Structure

```
server/
├── db/
│   ├── client.ts            # better-sqlite3 + drizzle instance (singleton)
│   ├── schema.ts            # Drizzle table: google_tokens
│   └── migrate.ts           # run migrations on server startup
├── auth/
│   ├── oauth.ts             # OAuth2Client factory, getOAuth2Client(), token persistence
│   └── routes.ts            # /api/auth/google, /api/auth/callback
├── providers/
│   ├── email.ts             # EmailProvider: PanelProvider<EmailData>
│   └── calendar.ts          # CalendarProvider: PanelProvider<CalendarData>
├── routes/
│   ├── email.ts             # GET /api/email → PanelResponse<EmailData>
│   ├── email-modify.ts      # POST /api/email/modify → { ok: true }
│   ├── labels.ts            # GET /api/labels → Label[]
│   └── calendar.ts          # GET /api/calendar → PanelResponse<CalendarData>
└── app.ts                   # register new routes
client/src/
├── components/panels/
│   ├── EmailPanel.tsx        # 7 states per UI-SPEC
│   └── CalendarPanel.tsx     # 7 states per UI-SPEC
├── lib/
│   └── api.ts               # add useEmail, useCalendar, useLabels, mutations
```

### Pattern 1: OAuth2Client Singleton with Token Persistence

**What:** A single `OAuth2Client` instance is created once and reused across all providers. Credentials are loaded from storage at startup; the `on('tokens')` event persists refreshed tokens back to SQLite.
**When to use:** Every server startup; never recreate per-request.

```typescript
// server/auth/oauth.ts
// Source: github.com/googleapis/google-api-nodejs-client README
import { google } from 'googleapis'
import { Entry } from '@napi-rs/keyring'
import { db } from '../db/client.js'
import { googleTokens } from '../db/schema.js'

const KEYCHAIN_SERVICE = 'dailydash'
const KEYCHAIN_ACCOUNT = 'google-refresh-token'

export function createOAuth2Client() {
  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID!,
    process.env.GOOGLE_CLIENT_SECRET!,
    'http://localhost:4000/api/auth/callback'
  )
  return oauth2Client
}

let _client: ReturnType<typeof createOAuth2Client> | null = null

export async function getOAuth2Client() {
  if (_client) return _client
  _client = createOAuth2Client()

  // Load refresh token from macOS Keychain
  const entry = new Entry(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT)
  const refreshToken = entry.getPassword()
  if (refreshToken) {
    // Load access token + expiry from SQLite
    const row = db.select().from(googleTokens).limit(1).get()
    _client.setCredentials({
      refresh_token: refreshToken,
      access_token: row?.accessToken ?? undefined,
      expiry_date: row?.tokenExpiryTs ?? undefined,
    })
  }

  // Persist new tokens when googleapis auto-refreshes
  _client.on('tokens', (tokens) => {
    if (tokens.refresh_token) {
      const entry = new Entry(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT)
      entry.setPassword(tokens.refresh_token)
    }
    if (tokens.access_token) {
      db.update(googleTokens)
        .set({ accessToken: tokens.access_token, tokenExpiryTs: tokens.expiry_date ?? null })
        .run()
    }
  })

  return _client
}

export function isAuthenticated(): boolean {
  const entry = new Entry(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT)
  const rt = entry.getPassword()
  return rt !== null
}
```

### Pattern 2: OAuth Route — Generate Consent URL + Handle Callback

```typescript
// server/auth/routes.ts
// Source: googleapis README + Google OAuth 2.0 docs
import { Hono } from 'hono'
import { google } from 'googleapis'
import { Entry } from '@napi-rs/keyring'
import { db } from '../db/client.js'
import { googleTokens } from '../db/schema.js'
import { createOAuth2Client } from './oauth.js'

export const authRoute = new Hono()

const SCOPES = [
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/calendar.readonly',
]

authRoute.get('/auth/google', (c) => {
  const client = createOAuth2Client()
  const url = client.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
    prompt: 'consent',  // force refresh_token on re-auth
  })
  return c.redirect(url)
})

authRoute.get('/auth/callback', async (c) => {
  const code = c.req.query('code')
  if (!code) return c.json({ error: 'Missing code' }, 400)

  const client = createOAuth2Client()
  const { tokens } = await client.getToken(code)

  if (tokens.refresh_token) {
    const entry = new Entry('dailydash', 'google-refresh-token')
    entry.setPassword(tokens.refresh_token)
  }
  if (tokens.access_token) {
    db.insert(googleTokens).values({
      accessToken: tokens.access_token,
      tokenExpiryTs: tokens.expiry_date ?? null,
    }).onConflictDoUpdate({ target: googleTokens.id, set: {
      accessToken: tokens.access_token,
      tokenExpiryTs: tokens.expiry_date ?? null,
    }}).run()
  }

  // Redirect back to the frontend
  return c.redirect('http://localhost:5173')
})
```

### Pattern 3: EmailProvider — List + Get + Unread Count

**What:** Two-step fetch: (1) `messages.list` for IDs, (2) `Promise.all` of `messages.get(METADATA)` for headers + snippet. Separate `labels.get(INBOX)` for true unread count.
**When to use:** On every GET /api/email request (with 300s cache TTL).

```typescript
// Source: developers.google.com/gmail/api/reference/rest/v1/users.messages
import { google } from 'googleapis'
import { getOAuth2Client } from '../auth/oauth.js'

const EMAIL_CAP = 25

async function fetchEmails() {
  const auth = await getOAuth2Client()
  const gmail = google.gmail({ version: 'v1', auth })

  // Get true unread count from INBOX label
  const labelRes = await gmail.users.labels.get({ userId: 'me', id: 'INBOX' })
  const unreadCount = labelRes.data.messagesUnread ?? 0

  // List most recent 25 unread messages (newest first — default order)
  const listRes = await gmail.users.messages.list({
    userId: 'me',
    q: 'is:unread in:inbox',
    maxResults: EMAIL_CAP,
  })
  const messageIds = listRes.data.messages ?? []

  // Fetch METADATA for each message in parallel
  const messages = await Promise.all(
    messageIds.map((m) =>
      gmail.users.messages.get({
        userId: 'me',
        id: m.id!,
        format: 'METADATA',
        metadataHeaders: ['From', 'Subject', 'Date'],
      })
    )
  )

  return {
    emails: messages.map((res) => {
      const headers = res.data.payload?.headers ?? []
      const from = headers.find((h) => h.name === 'From')?.value ?? ''
      const subject = headers.find((h) => h.name === 'Subject')?.value ?? ''
      const date = headers.find((h) => h.name === 'Date')?.value ?? ''
      return {
        id: res.data.id!,
        from,
        subject,
        snippet: res.data.snippet ?? '',
        internalDate: res.data.internalDate ?? '0',
        isUnread: (res.data.labelIds ?? []).includes('UNREAD'),
      }
    }),
    unreadCount,
  }
}
```

### Pattern 4: Gmail Modify Operations (Triage)

```typescript
// Source: developers.google.com/gmail/api/reference/rest/v1/users.messages/modify
// Archive: remove INBOX label
await gmail.users.messages.modify({
  userId: 'me',
  id: messageId,
  requestBody: { removeLabelIds: ['INBOX'] },
})

// Mark as read: remove UNREAD label
await gmail.users.messages.modify({
  userId: 'me',
  id: messageId,
  requestBody: { removeLabelIds: ['UNREAD'] },
})

// Apply label (user-created label ID like 'Label_1234567890')
await gmail.users.messages.modify({
  userId: 'me',
  id: messageId,
  requestBody: { addLabelIds: [labelId] },
})
```

### Pattern 5: Calendar Events — Today Filtered

```typescript
// Source: developers.google.com/calendar/api/v3/reference/events/list
const calendar = google.calendar({ version: 'v3', auth })

// Compute local midnight-to-midnight
const now = new Date()
const timeMin = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
const timeMax = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString()

const res = await calendar.events.list({
  calendarId: 'primary',   // or calendarIds from config
  timeMin,
  timeMax,
  singleEvents: true,       // expand recurring events
  orderBy: 'startTime',     // chronological
  showDeleted: false,
})

// Filter declined events client-side
const items = (res.data.items ?? []).filter((event) => {
  const selfAttendee = (event.attendees ?? []).find((a) => a.self)
  return selfAttendee?.responseStatus !== 'declined'
})

// Detect all-day vs timed
const isAllDay = (event) => Boolean(event.start?.date && !event.start?.dateTime)
```

### Pattern 6: TanStack Query Optimistic Mutation (D-04)

```typescript
// Source: tanstack.com/query/v5/docs/framework/react/guides/optimistic-updates
import { useMutation, useQueryClient } from '@tanstack/react-query'

function useArchiveEmail() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (messageId: string) =>
      fetch('/api/email/modify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: messageId, action: 'archive' }),
      }),
    onMutate: async (messageId) => {
      // Cancel in-flight email queries
      await queryClient.cancelQueries({ queryKey: ['email'] })
      // Snapshot previous state
      const previous = queryClient.getQueryData(['email'])
      // Optimistically remove message
      queryClient.setQueryData(['email'], (old: EmailPanelResponse) => ({
        ...old,
        data: old.data
          ? { ...old.data, emails: old.data.emails.filter((e) => e.id !== messageId) }
          : old.data,
      }))
      return { previous }
    },
    onError: (_err, _messageId, context) => {
      // Rollback to snapshot
      if (context?.previous) {
        queryClient.setQueryData(['email'], context.previous)
      }
    },
    onSettled: () => {
      // Re-fetch for authoritative server state
      queryClient.invalidateQueries({ queryKey: ['email'] })
    },
  })
}
```

### Pattern 7: Auth Error Detection → Reconnect State (D-02)

The backend detects auth errors and signals them in the `PanelResponse` envelope. The frontend EmailPanel/CalendarPanel checks for the `authError` flag to render the Reconnect state instead of the Error state.

```typescript
// server/providers/email.ts — error classification
try {
  const data = await fetchEmails()
  response.data = data
} catch (err) {
  const msg = err instanceof Error ? err.message : 'Unknown'
  // googleapis throws GaxiosError with status 401 or message containing 'invalid_grant'
  const isAuthError = msg.includes('invalid_grant') ||
    msg.includes('Token has been expired') ||
    (err as { status?: number }).status === 401
  response.error = isAuthError ? 'AUTH_ERROR' : msg
}
```

```typescript
// client EmailPanel — state routing
const isAuthError = data?.error === 'AUTH_ERROR' || !isAuthenticated
// Show reconnect state if isAuthError, otherwise show generic error state
```

> Note: `isAuthenticated` must be exposed via a lightweight `/api/auth/status` route (GET, returns `{ authenticated: boolean }`). The frontend checks this on mount to determine whether to show the Connect state (no tokens ever stored) vs Reconnect state (tokens stored but failing).

### Pattern 8: Drizzle Schema for Token Storage

```typescript
// server/db/schema.ts
// Source: orm.drizzle.team/docs/get-started-sqlite
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'

export const googleTokens = sqliteTable('google_tokens', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  accessToken: text('access_token'),
  tokenExpiryTs: integer('token_expiry_ts'),  // milliseconds (Date.getTime())
})
// Single row (id=1); upsert on auth callback and on token refresh
```

### Pattern 9: Drizzle + better-sqlite3 DB Client Singleton

```typescript
// server/db/client.ts
// Source: orm.drizzle.team/docs/get-started-sqlite
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import * as schema from './schema.js'
import { join } from 'node:path'
import { homedir } from 'node:os'

const DB_PATH = join(homedir(), '.config', 'dailydash', 'state.db')
const sqlite = new Database(DB_PATH)
export const db = drizzle(sqlite, { schema })
```

### Pattern 10: @napi-rs/keyring Usage

```typescript
// Source: github.com/Brooooooklyn/keyring-node README
import { Entry } from '@napi-rs/keyring'

// Store refresh token
const entry = new Entry('dailydash', 'google-refresh-token')
entry.setPassword(refreshToken)

// Retrieve refresh token
const refreshToken = entry.getPassword()  // returns null if not set

// Delete (on explicit disconnect)
entry.deletePassword()
```

`Entry` constructor: `new Entry(service: string, account: string)`. Methods are synchronous.

### Anti-Patterns to Avoid
- **Calling `createOAuth2Client()` per request:** Loses the singleton's cached credentials and breaks auto-refresh. Always use the `getOAuth2Client()` singleton getter.
- **Storing the refresh token in SQLite plaintext:** The refresh token grants indefinite access; it must live in the macOS Keychain via `@napi-rs/keyring`.
- **Using `keyring-node` package:** The npm package `keyring-node@1.0.1` is not the Keychain library. The correct package is `@napi-rs/keyring`.
- **Using `resultSizeEstimate` for unread count:** It is an estimate and may be wrong for large inboxes. Use `labels.get(INBOX).messagesUnread` for the true count (D-08).
- **Using `messages.list` format=FULL for all 25 messages:** Full message bodies are large. Use METADATA format with `metadataHeaders: ['From', 'Subject', 'Date']` and rely on `snippet` for preview.
- **Keeping app in "Testing" publishing status:** Refresh tokens expire every 7 days. Must publish to "In Production" before storing the first real token.
- **`prompt: 'consent'` on every auth redirect:** Only needed when re-authenticating to force refresh_token issuance. On first auth it may not be necessary, but it is safe to always include.
- **Generating auth URL with `access_type: 'online'`:** This disables refresh tokens. Always use `access_type: 'offline'`.
- **Using `orderBy: 'startTime'` without `singleEvents: true`:** The Calendar API only allows `startTime` ordering when `singleEvents` is true.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| OAuth2 token exchange | Custom fetch to /oauth2/v4/token | `googleapis` `OAuth2Client.getToken()` | Handles code exchange, expiry_date computation, token shape |
| Access token auto-refresh | Timer-based or cron refresh logic | `googleapis` auto-refresh via `setCredentials` | Library detects expiry before each API call and refreshes automatically; `on('tokens')` event fires with new tokens |
| macOS Keychain access | NAPI bindings or security CLI | `@napi-rs/keyring` `Entry` class | Cross-version NAPI bindings handle Keychain without shell exec |
| SQLite schema & migrations | Manual SQL `CREATE TABLE` | Drizzle ORM + drizzle-kit | Type-safe schema, auto-generated migrations, query builder |
| Gmail search queries | Custom HTTP to Gmail REST | `googleapis` `gmail.users.messages.list/get/modify` | Handles auth headers, response types, retries |
| Unread count accuracy | Count from `messages.list` results | `gmail.users.labels.get({ id: 'INBOX' }).messagesUnread` | `messagesUnread` is a server-maintained exact count; `resultSizeEstimate` is an estimate |
| Calendar recurring event expansion | Custom recurrence math | `singleEvents: true` in Calendar API | API expands all recurrences into individual instances |

**Key insight:** The `googleapis` `OAuth2Client` handles the full OAuth lifecycle — never touch the token endpoints directly. Setting credentials once via `setCredentials` with a valid `refresh_token` is sufficient; the library auto-refreshes before any API call that would use an expired access token.

---

## Common Pitfalls

### Pitfall 1: Refresh Tokens Expire in 7 Days
**What goes wrong:** User authenticates, everything works for a week, then all Gmail/Calendar calls fail with `invalid_grant`.
**Why it happens:** The Google OAuth consent screen is in "Testing" publishing status. Google deliberately invalidates refresh tokens for unverified apps after 7 days when the user type is "External" and publishing status is "Testing".
**How to avoid:** In Google Cloud Console → APIs & Services → OAuth consent screen → publish status → click "Publish App". The app becomes "In Production" (unverified, but single-user so no verification required). Users see a one-time "unverified app" warning but tokens no longer expire in 7 days.
**Warning signs:** `invalid_grant` errors exactly 7 days after initial auth.

### Pitfall 2: Refresh Token Is Only Returned Once
**What goes wrong:** First auth works, user accidentally re-triggers auth flow, refresh token is not returned, old token is overwritten with `undefined`.
**Why it happens:** Google only returns `refresh_token` on the **first** authorization, or when `prompt: 'consent'` forces re-consent.
**How to avoid:** In the auth callback, only overwrite the keychain entry if `tokens.refresh_token` is present. Never set `null` or `undefined` over an existing refresh token.
**Warning signs:** Auth works once, then fails silently after a second auth flow.

### Pitfall 3: `access_type: 'online'` Disables Refresh Tokens
**What goes wrong:** OAuth flow completes but no `refresh_token` is ever received.
**Why it happens:** `access_type: 'online'` (default) does not return a refresh token.
**How to avoid:** Always pass `access_type: 'offline'` to `generateAuthUrl`.

### Pitfall 4: OAuth Client Type — Desktop vs Web Application
**What goes wrong:** Developer creates "Desktop app" client type in Cloud Console, which prevents registering specific redirect URIs, causing redirect URI mismatch errors.
**Why it happens:** Desktop app clients auto-allow all localhost ports but some implementations do not support the Hono route-based callback.
**How to avoid:** Create a "Web Application" client type in Google Cloud Console. Register `http://localhost:4000/api/auth/callback` as an Authorized Redirect URI. Localhost URIs are exempt from the HTTPS requirement. [CITED: developers.google.com/identity/protocols/oauth2/web-server]

### Pitfall 5: `orderBy: 'startTime'` Without `singleEvents: true`
**What goes wrong:** Calendar API returns a 400 error: "orderBy=startTime is only available when singleEvents=true".
**Why it happens:** Recurring events don't have individual start times until expanded.
**How to avoid:** Always set `singleEvents: true` when using `orderBy: 'startTime'`.

### Pitfall 6: `keyring-node` vs `@napi-rs/keyring` — Wrong Package Name
**What goes wrong:** `npm install keyring-node` installs a completely unrelated Sequelize/encryption package that has no macOS Keychain functionality.
**Why it happens:** The GitHub repository is named `keyring-node` but it is published on npm under the scoped name `@napi-rs/keyring`.
**How to avoid:** Always install `@napi-rs/keyring`, never `keyring-node`.

### Pitfall 7: Drizzle DB Not Initialized Before Server Start
**What goes wrong:** Server starts, email provider is called, Drizzle queries fail because the `google_tokens` table does not exist.
**Why it happens:** Drizzle migrations must be run explicitly — they do not auto-run.
**How to avoid:** Call `migrate()` in `server/index.ts` during startup, before registering routes.

### Pitfall 8: `better-sqlite3` Requires Rebuild on Node Version Change
**What goes wrong:** `better-sqlite3` native binding fails to load after Node.js version change.
**Why it happens:** Native NAPI bindings are compiled for a specific Node.js ABI.
**How to avoid:** Run `npm rebuild better-sqlite3` after switching Node.js versions. Document in project README.

### Pitfall 9: `Promise.all` for 25 Gmail Messages May Hit Quota
**What goes wrong:** Fetching 25 messages in parallel makes 25 simultaneous requests, potentially hitting Gmail API per-minute quota.
**Why it happens:** Gmail API has per-user rate limits.
**How to avoid:** For a single-user local app at this volume, `Promise.all(25 requests)` is well within Gmail's quota. Monitor if API starts returning 429 responses. If needed, cap concurrency with a pool of ~10.

### Pitfall 10: Auth Error vs Generic Error — Wrong Reconnect State
**What goes wrong:** A network error or transient 503 from Gmail causes the panel to show the "Reconnect Google" state, leading the user to re-authenticate unnecessarily.
**Why it happens:** Not distinguishing `invalid_grant` / 401 (auth errors) from other errors (transient API failures).
**How to avoid:** Only set `error: 'AUTH_ERROR'` in the PanelResponse when the error is `invalid_grant`, `Token has been expired or revoked`, or HTTP 401. All other errors surface as generic error state with a Retry button.

---

## OAuth User Setup Prerequisites

> These are blocking prerequisites that must be documented and confirmed by the user before Phase 4 execution begins.

1. **Google Cloud Project:** Must exist with Gmail API and Google Calendar API enabled.
2. **OAuth Consent Screen:** Must be configured with "External" user type, published to "In Production" status (not "Testing").
3. **OAuth Client Credentials:** "Web Application" client type with `http://localhost:4000/api/auth/callback` as an Authorized Redirect URI. `client_id` and `client_secret` must be available.
4. **Scope selection:** `https://www.googleapis.com/auth/gmail.modify` and `https://www.googleapis.com/auth/calendar.readonly` listed in the consent screen.
5. **Credential storage:** `client_id` and `client_secret` stored in `~/.config/dailydash/secrets.json` (extend `SecretsConfigSchema` to add `googleClientId` and `googleClientSecret` fields). These are not API keys — they identify the OAuth app, not a user.

> **Verification requirement note:** `gmail.modify` is classified as a restricted scope and normally requires a full security assessment to publish. However, the single-user personal app exemption applies: Google permits operation with fewer than 100 users (including 1) without formal verification. Users see a "This app isn't verified" warning screen and must click "Continue" — this is the expected and acceptable flow for a personal tool. [CITED: support.google.com/cloud/answer/7454865]

---

## State of the Art

| Old Approach | Current Approach | Impact |
|--------------|------------------|--------|
| `keytar` | `@napi-rs/keyring` | keytar is archived/deprecated; @napi-rs/keyring is the maintained NAPI-RS successor with 100% API compatibility |
| Gmail batch HTTP API | `Promise.all` with METADATA format | googleapis Node.js client does not support native batch requests; Promise.all of METADATA-format gets is the practical alternative for < 50 messages |
| `calendar.events.list` with `orderBy: 'updated'` | `orderBy: 'startTime'` + `singleEvents: true` | startTime ordering produces chronological day view; `updated` ordering is for sync use cases |
| Polling for auth status | `on('tokens')` event | googleapis auto-refresh fires the `on('tokens')` event with new tokens — persist them without polling |

**Deprecated/outdated:**
- `keytar`: GitHub/Atom team archived it; NAPI bindings fail on newer Node/macOS. Do not use.
- `access_type: 'online'`: Prevents refresh tokens. Always use `offline`.
- Loopback IP (`http://127.0.0.1`) redirect URIs: Deprecated for some client types. Use `http://localhost` with explicit port.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | "Web Application" OAuth client type in Cloud Console is preferable to "Desktop app" for the Hono callback route | Architecture Patterns / Pitfall 4 | Low risk — both work for localhost; Desktop app may not require registering redirect URIs but Web Application is explicit and standard |
| A2 | `labels.get(INBOX).messagesUnread` returns the true unread count | Gmail API section | Low — multiple sources confirm; fallback: use messages.list with `q=is:unread in:inbox` and count results |
| A3 | The `on('tokens')` event fires on every auto-refresh (not just first auth) | Token lifecycle | If wrong: access token in SQLite goes stale; fallback: call `oauth2Client.getAccessToken()` on each provider fetch to ensure freshness |
| A4 | `prompt: 'consent'` forces a new `refresh_token` on re-auth flows | Auth route | If wrong: re-auth flow returns no refresh_token and the keychain entry is not updated; acceptable since old token may still be valid |
| A5 | `@napi-rs/keyring` `Entry.getPassword()` returns `null` (not throws) when entry doesn't exist | keyring usage | If wrong: `isAuthenticated()` check throws instead of returning false; must wrap in try/catch as safety |
| A6 | Gmail `messages.list` default sort is newest-first | Gmail list pattern | Low — per API docs default order is "as-received"; snippet below confirms; worth testing against live account |
| A7 | `better-sqlite3` and `@napi-rs/keyring` work with Node 25.8.1 (current environment) | Environment | Low — both are mature NAPI libraries; check if prebuild is available for Node 25 ABI or if node-gyp build is needed |

**If table is empty:** All claims were verified or cited — this table is NOT empty; A1–A7 document areas where behavior was inferred from docs rather than live-tested.

---

## Open Questions (RESOLVED)

1. **`@napi-rs/keyring` prebuild for Node 25**
   - What we know: `@napi-rs/keyring` provides prebuilds for common Node LTS versions. Node 25.8.1 is a current/odd release (not LTS).
   - What's unclear: Whether a prebuild exists for Node 25 ABI, or if node-gyp compilation will be needed.
   - Recommendation: Wave 0 task should attempt `npm install @napi-rs/keyring` and verify it loads with `require('@napi-rs/keyring')` before any other auth code is written. If it fails to load, document the Node version constraint and suggest switching to Node 22 LTS.

2. **`better-sqlite3` prebuild for Node 25**
   - Same concern as above. `better-sqlite3@12.11.1` added Node 23+ support; Node 25 should be covered but needs verification.
   - Recommendation: Same Wave 0 verification step.

3. **Google Cloud Project setup status**
   - What we know: Phase 4 CONTEXT.md documents this as a prerequisite.
   - What's unclear: Whether the user has already created the Google Cloud Project and OAuth credentials, or if this is a new setup.
   - Recommendation: Plan Wave 0 must include a "Cloud Console setup checklist" task with explicit instructions for the user to complete before any code runs.

4. **On-demand vs node-cron token refresh**
   - What we know: googleapis auto-refreshes on each API call if the access token is expired; node-cron can pre-warm tokens between API calls.
   - What's unclear: Whether proactive cron-based refresh adds meaningful value for a 5/10 minute polling cadence.
   - Recommendation: Use on-demand refresh (let googleapis handle it) for simplicity. Add node-cron pre-warming only if cold-start latency becomes noticeable.

5. **`/api/auth/status` endpoint design**
   - What we know: The frontend needs to distinguish "never authenticated" (show Connect) from "auth error" (show Reconnect).
   - What's unclear: Whether to use a dedicated route or embed `authenticated: boolean` in the email/calendar PanelResponse.
   - Recommendation: Embed `authenticated: boolean` in `EmailData` and `CalendarData` response types (like `configured: boolean` in `UptimeData`). This avoids an extra round-trip.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | All server code | ✓ | v25.8.1 | — |
| npm | Package install | ✓ | Included with Node | — |
| macOS Keychain | `@napi-rs/keyring` | ✓ (macOS) | 24.5.0 (Darwin) | None — local macOS app |
| `googleapis` | Email/Calendar providers | ✗ (not installed) | 173.0.0 available | None — required |
| `@napi-rs/keyring` | Token storage | ✗ (not installed) | 1.3.0 available | None — required |
| `better-sqlite3` | SQLite DB | ✗ (not installed) | 12.11.1 available | None — required |
| `drizzle-orm` | Schema + queries | ✗ (not installed) | 0.45.2 available | None — required |
| `drizzle-kit` | Migrations | ✗ (not installed) | 0.31.10 available | None — required |
| Google Cloud credentials | OAuth flow | Unknown | — | Human setup prerequisite |

**Missing dependencies with no fallback:**
- `googleapis`, `@napi-rs/keyring`, `better-sqlite3`, `drizzle-orm`, `drizzle-kit` — all must be installed as part of Wave 0
- Google Cloud credentials (client_id, client_secret) — human prerequisite, cannot be automated

**Package.json fix required:**
The root `package.json` currently declares zero runtime `dependencies` (everything is under `devDependencies`). The `server/package.json` has its own `dependencies`. New server packages should be installed via `--prefix server` and land in `server/package.json` `dependencies`. Additionally, the root package.json should gain a proper `dependencies` block for client runtime packages (react, etc.) — this is a cleanup task to make `npm install` on a fresh clone work correctly.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.8 |
| Config file | `vitest.config.ts` (root) |
| Quick run command | `npm test -- --run --reporter=verbose` |
| Full suite command | `npm test` |
| Server tests environment | `node` (via environmentMatchGlobs) |
| Client tests environment | `jsdom` (via environmentMatchGlobs) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| AUTH-01 | OAuth URL generation produces correct scopes + access_type=offline | unit | `npm test -- server/auth/oauth.test.ts` | ❌ Wave 0 |
| AUTH-01 | Auth callback exchanges code → stores token in keychain + DB | unit (mocked keyring + DB) | `npm test -- server/auth/routes.test.ts` | ❌ Wave 0 |
| AUTH-02 | OAuth2Client.on('tokens') fires → updates SQLite access token | unit | `npm test -- server/auth/oauth.test.ts` | ❌ Wave 0 |
| EM-01 | EmailProvider returns 25 emails with from/subject/snippet | unit (mock googleapis) | `npm test -- server/providers/email.test.ts` | ❌ Wave 0 |
| EM-02 | Unread count comes from labels.get(INBOX).messagesUnread, not list count | unit (mock googleapis) | `npm test -- server/providers/email.test.ts` | ❌ Wave 0 |
| EM-03 | Archive calls messages.modify with removeLabelIds: ['INBOX'] | unit | `npm test -- server/routes/email-modify.test.ts` | ❌ Wave 0 |
| EM-04 | Mark-read calls messages.modify with removeLabelIds: ['UNREAD'] | unit | `npm test -- server/routes/email-modify.test.ts` | ❌ Wave 0 |
| EM-05 | Apply-label calls messages.modify with addLabelIds: [id] | unit | `npm test -- server/routes/email-modify.test.ts` | ❌ Wave 0 |
| CL-01 | Calendar provider filters declined events, separates all-day | unit (mock googleapis) | `npm test -- server/providers/calendar.test.ts` | ❌ Wave 0 |
| AUTH-01 | Live OAuth consent flow completes and tokens are stored | manual/e2e | — | Manual only |
| AUTH-02 | Auto-refresh works after 1h without user action | manual/e2e | — | Manual only |

### Mocking Strategy

All googleapis calls must be mocked in unit tests. The recommended approach for this codebase:

```typescript
// In vitest: mock the googleapis module
vi.mock('googleapis', () => ({
  google: {
    auth: { OAuth2: vi.fn().mockReturnValue({ /* mock OAuth2Client */ }) },
    gmail: vi.fn().mockReturnValue({ /* mock gmail service */ }),
    calendar: vi.fn().mockReturnValue({ /* mock calendar service */ }),
  }
}))
```

`@napi-rs/keyring` `Entry` class must also be mocked in server tests (the Keychain is not accessible in CI or test environments):

```typescript
vi.mock('@napi-rs/keyring', () => ({
  Entry: vi.fn().mockImplementation(() => ({
    getPassword: vi.fn().mockReturnValue('mock-refresh-token'),
    setPassword: vi.fn(),
    deletePassword: vi.fn(),
  }))
}))
```

### Sampling Rate
- **Per task commit:** `npm test -- --run server/providers/email.test.ts server/providers/calendar.test.ts`
- **Per wave merge:** `npm test`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `server/auth/oauth.test.ts` — covers AUTH-01 (URL generation) + AUTH-02 (token refresh event)
- [ ] `server/auth/routes.test.ts` — covers AUTH-01 (callback handler, token storage)
- [ ] `server/providers/email.test.ts` — covers EM-01, EM-02
- [ ] `server/routes/email-modify.test.ts` — covers EM-03, EM-04, EM-05
- [ ] `server/providers/calendar.test.ts` — covers CL-01
- [ ] `server/db/schema.ts` + `server/db/client.ts` — prerequisite for auth + email/calendar tests
- [ ] `npx shadcn@latest add popover command` — required for label picker (EM-05 frontend)

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | Yes — OAuth flow | googleapis OAuth2Client; refresh token in macOS Keychain, not plaintext file |
| V3 Session Management | Yes — access token persistence | SQLite stores access_token with expiry; auto-refresh via googleapis |
| V4 Access Control | Yes — email/calendar data is owner's own | BFF pattern: all API calls server-side, never expose tokens to browser |
| V5 Input Validation | Yes | Zod validation on auth callback query params; sanitize email content before logging (never log snippets) |
| V6 Cryptography | Partial — macOS Keychain handles encryption | keyring-rs uses OS Keychain (AES-256 encrypted); no hand-rolled crypto |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Refresh token exposure | Information Disclosure | Store only in macOS Keychain via `@napi-rs/keyring`; never write to SQLite or log |
| CSRF on OAuth callback | Spoofing | Add `state` parameter to `generateAuthUrl` and verify it in callback; or accept risk (single-user local app) |
| Prompt injection via email content | Tampering | OUT OF SCOPE (Claude summarization deferred to Phase 5+); email snippet is displayed-only |
| Access token in browser | Information Disclosure | BFF pattern: access_token never leaves the Node.js backend |
| `client_secret` in git | Information Disclosure | Store in `~/.config/dailydash/secrets.json` (gitignored); add to `SecretsConfigSchema` |
| Code injection via label names | Tampering | Label names are rendered as text, not executed; standard React JSX prevents XSS |

> **Prompt injection note (from ROADMAP risk flag):** Email content is untrusted input. In Phase 4, email content (sender, subject, snippet) is only displayed — never passed to an LLM. This threat becomes relevant in the deferred Claude summarization phase, where email content must be wrapped in structural delimiters before being included in prompts.

---

## Sources

### Primary (HIGH confidence)
- `github.com/googleapis/google-api-nodejs-client` README — OAuth2Client constructor, generateAuthUrl, getToken, setCredentials, on('tokens') pattern [VERIFIED]
- `googleapis.dev/nodejs/googleapis/latest/` — official API reference [CITED]
- `developers.google.com/gmail/api/reference/rest/v1/users.messages/list` — messages.list parameters, response shape [CITED]
- `developers.google.com/gmail/api/reference/rest/v1/users.messages/get` — METADATA format, metadataHeaders, snippet, labelIds [CITED]
- `developers.google.com/gmail/api/reference/rest/v1/users.messages/modify` — archive (remove INBOX), mark-read (remove UNREAD), apply-label (addLabelIds) [CITED]
- `developers.google.com/gmail/api/reference/rest/v1/users.labels/list` — label resource shape (id, name, type) [CITED]
- `developers.google.com/calendar/api/v3/reference/events/list` — timeMin/timeMax, singleEvents, orderBy, showDeleted, attendees declined filter, all-day vs timed detection [CITED]
- `tanstack.com/query/v5/docs/framework/react/guides/optimistic-updates` — onMutate/onError/onSettled pattern, cancelQueries, setQueryData, getQueryData [CITED]
- `npm view googleapis`, `npm view @napi-rs/keyring`, `npm view better-sqlite3`, `npm view drizzle-orm`, `npm view drizzle-kit`, `npm view node-cron` — version and repository verification [VERIFIED: npm registry]
- `github.com/Brooooooklyn/keyring-node` README — `@napi-rs/keyring` package name, Entry class API, setPassword/getPassword/deletePassword [CITED]

### Secondary (MEDIUM confidence)
- `support.google.com/cloud/answer/7454865` — unverified app user cap (100 users), personal use exemption [CITED]
- `nango.dev/blog/google-oauth-invalid-grant-token-has-been-expired-or-revoked/` — invalid_grant causes including 7-day Testing mode expiry [CITED via WebSearch]
- WebSearch results on Testing vs Production refresh token lifetime — multiple consistent community sources confirm 7-day limit in Testing mode [MEDIUM]
- `developers.google.com/identity/protocols/oauth2/native-app` — localhost redirect URI requirements, recommended client type [CITED]
- `developers.google.com/workspace/gmail/api/guides/batch` — batch request limit (100 max, 50 recommended) and Node.js client lacks native batch support [CITED]

### Tertiary (LOW confidence, training knowledge)
- googleapis `on('tokens')` event fires on every auto-refresh (not just first auth) — [ASSUMED] based on library behavior; see Assumptions Log A3
- `labels.get(INBOX).messagesUnread` returns exact count vs estimate — [VERIFIED: multiple sources confirm]; messagesUnread field confirmed from community examples
- `Entry.getPassword()` returns `null` when not set (vs throws) — [ASSUMED] based on keytar-compatible API; see A5

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all packages verified on npm registry from authoritative maintainers
- OAuth flow: HIGH — cited from official googleapis docs and Google developer docs
- Gmail API: HIGH — cited from official reference docs
- Calendar API: HIGH — cited from official reference docs
- keyring-node package name: HIGH (discrepancy fully resolved: use `@napi-rs/keyring`)
- Optimistic mutations: HIGH — cited from TanStack Query v5 official docs
- OAuth consent screen publication: MEDIUM — sourced from Google support docs + community verification
- Pitfalls: HIGH (OAuth) / MEDIUM (environment-specific issues)

**Research date:** 2026-06-17
**Valid until:** 2026-07-17 (30 days; googleapis and Google OAuth policies are stable)
