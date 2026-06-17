# Phase 4: Google OAuth + Email + Calendar — Pattern Map

**Mapped:** 2026-06-17
**Files analyzed:** 19 new/modified files
**Analogs found:** 14 / 19 (5 net-new with no codebase analog)

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `server/db/schema.ts` | model | CRUD | — | no analog (net-new) |
| `server/db/client.ts` | config | CRUD | `server/config/loader.ts` | partial (singleton init pattern) |
| `server/db/migrate.ts` | utility | batch | `server/index.ts` (startup init) | partial |
| `server/auth/oauth.ts` | service | request-response | — | no analog (net-new) |
| `server/auth/routes.ts` | route | request-response | `server/routes/uptime.ts` + `server/app.ts` | role-match |
| `server/providers/email.ts` | provider/service | request-response | `server/providers/uptime.ts` | exact |
| `server/providers/calendar.ts` | provider/service | request-response | `server/providers/uptime.ts` | exact |
| `server/routes/email.ts` | route | request-response | `server/routes/uptime.ts` | exact |
| `server/routes/email-modify.ts` | route | request-response | `server/routes/agents.ts` | role-match |
| `server/routes/labels.ts` | route | request-response | `server/routes/agents.ts` | role-match |
| `server/routes/calendar.ts` | route | request-response | `server/routes/uptime.ts` | exact |
| `server/app.ts` (modify) | config | — | `server/app.ts` | exact (add routes) |
| `server/index.ts` (modify) | config | — | `server/index.ts` | exact (add migrate()) |
| `server/config/schemas.ts` (modify) | config | — | `server/config/schemas.ts` | exact (add fields) |
| `client/src/lib/api.ts` (modify) | hook/service | request-response | `client/src/lib/api.ts` (useUptime, useAgents) | exact |
| `client/src/components/panels/EmailPanel.tsx` | component | request-response | `client/src/components/panels/AgentsPanel.tsx` | exact |
| `client/src/components/panels/CalendarPanel.tsx` | component | request-response | `client/src/components/panels/ProjectNotesPanel.tsx` | exact |
| `client/src/components/panels/panel-registry.ts` (no-op) | config | — | `client/src/components/panels/panel-registry.ts` | exact (slots already wired) |
| `client/src/components/panels/LabelPicker.tsx` | component | event-driven | — | no analog (net-new) |

---

## Pattern Assignments

### `server/db/client.ts` (config — DB singleton init)

**Analog:** `server/config/loader.ts` (singleton init + `homedir()` path construction)

**Imports pattern** (loader.ts lines 1–10):
```typescript
import { readFileSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
```

**Singleton init + path pattern** (loader.ts lines 16–18, 47–51):
```typescript
function getConfigDir(): string {
  return process.env.DAILYDASH_CONFIG_DIR ?? join(homedir(), '.config', 'dailydash')
}
```

**New pattern (from RESEARCH.md Pattern 9) — no codebase analog:**
```typescript
// server/db/client.ts
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import * as schema from './schema.js'
import { join } from 'node:path'
import { homedir } from 'node:os'

const DB_PATH = join(homedir(), '.config', 'dailydash', 'state.db')
const sqlite = new Database(DB_PATH)
export const db = drizzle(sqlite, { schema })
```

**Key copy points:** Use `homedir()` + `join()` exactly as `loader.ts` does — same `~/.config/dailydash/` path. The `db` export is a singleton (never re-create per-request, matches the `uptimeProvider` singleton pattern).

---

### `server/db/schema.ts` (model — Drizzle schema)

**Analog:** None in codebase. Net-new Drizzle ORM. Use RESEARCH.md Pattern 8.

**New pattern (from RESEARCH.md Pattern 8):**
```typescript
// server/db/schema.ts
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'

export const googleTokens = sqliteTable('google_tokens', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  accessToken: text('access_token'),
  tokenExpiryTs: integer('token_expiry_ts'),  // milliseconds (Date.getTime())
})
// Single-row design: id=1 always. Upsert on auth callback and on token refresh.
```

---

### `server/db/migrate.ts` (utility — run migrations on startup)

**Analog:** `server/index.ts` startup block (lines 8–16) — crash-early pattern.

**Startup crash-early pattern** (index.ts lines 8–16):
```typescript
try {
  loadConfig()
  loadSecrets()
} catch (err) {
  console.error('[dailydash] Fatal: invalid config or secrets file:')
  console.error(err instanceof Error ? err.message : String(err))
  process.exit(1)
}
```

**New pattern (no codebase analog for Drizzle migrate):**
```typescript
// server/db/migrate.ts
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { db } from './client.js'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const migrationsFolder = join(fileURLToPath(import.meta.url), '..', 'migrations')

export function runMigrations() {
  migrate(db, { migrationsFolder })
}
```

Call `runMigrations()` inside the startup try/catch in `server/index.ts` before `serve()` — follows the crash-early pattern already present in `server/index.ts`.

---

### `server/auth/oauth.ts` (service — OAuth2Client singleton + keychain)

**Analog:** None in codebase. Net-new OAuth + `@napi-rs/keyring` integration.

**Key pattern (from RESEARCH.md Pattern 1):**
```typescript
// server/auth/oauth.ts
import { google } from 'googleapis'
import { Entry } from '@napi-rs/keyring'
import { db } from '../db/client.js'
import { googleTokens } from '../db/schema.js'

const KEYCHAIN_SERVICE = 'dailydash'
const KEYCHAIN_ACCOUNT = 'google-refresh-token'

export function createOAuth2Client() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID!,
    process.env.GOOGLE_CLIENT_SECRET!,
    'http://localhost:4000/api/auth/callback'
  )
}

let _client: ReturnType<typeof createOAuth2Client> | null = null

export async function getOAuth2Client() {
  if (_client) return _client
  _client = createOAuth2Client()
  // Load refresh token from macOS Keychain
  const entry = new Entry(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT)
  const refreshToken = entry.getPassword()  // null if not set (A5: wrap in try/catch)
  if (refreshToken) {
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
      new Entry(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT).setPassword(tokens.refresh_token)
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
  try {
    const entry = new Entry(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT)
    return entry.getPassword() !== null
  } catch {
    return false
  }
}
```

**Critical notes:**
- `getOAuth2Client()` is the ONLY entry point to use — never call `createOAuth2Client()` per-request (loses cached credentials).
- `entry.getPassword()` MAY throw if the Keychain is inaccessible; wrap in try/catch (Assumption A5).
- Credentials come from `~/.config/dailydash/secrets.json` via `loadSecrets()` or from `process.env` — planner decides. Consistent with `loadSecrets()` pattern from `server/config/loader.ts`.

---

### `server/auth/routes.ts` (route — OAuth consent redirect + callback)

**Analog:** `server/routes/uptime.ts` (Hono route pattern — lines 1–33) + `server/app.ts` (registration pattern).

**Route declaration pattern** (routes/uptime.ts lines 1–6):
```typescript
import { Hono } from 'hono'
import type { PanelResponse } from '../providers/types.js'
import type { UptimeData } from '../providers/uptime.js'
import { uptimeProvider } from '../providers/uptime.js'

export const uptimeRoute = new Hono()
```

**Auth route pattern (from RESEARCH.md Pattern 2 — no codebase analog for OAuth):**
```typescript
// server/auth/routes.ts
import { Hono } from 'hono'
import { Entry } from '@napi-rs/keyring'
import { db } from '../db/client.js'
import { googleTokens } from '../db/schema.js'
import { createOAuth2Client, isAuthenticated } from './oauth.js'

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
    prompt: 'consent',
  })
  return c.redirect(url)
})

authRoute.get('/auth/callback', async (c) => {
  const code = c.req.query('code')
  if (!code) return c.json({ error: 'Missing code' }, 400)
  // ... getToken + store refresh in keychain + store access in DB + redirect
  return c.redirect('http://localhost:5173')
})

authRoute.get('/auth/status', (c) => {
  return c.json({ authenticated: isAuthenticated() })
})
```

**Registration in app.ts** (app.ts lines 1–21 — add one line):
```typescript
import { authRoute } from './auth/routes.js'
// ...
app.route('/api', authRoute)
```

---

### `server/providers/email.ts` (provider, request-response) — EXACT ANALOG

**Analog:** `server/providers/uptime.ts` — copy the full `PanelProvider<T>` class structure.

**Imports pattern** (uptime.ts lines 1–3):
```typescript
import type { PanelProvider } from './types.js'
import { loadSecrets } from '../config/loader.js'
```

**Public types pattern** (uptime.ts lines 5–31):
```typescript
// Mirror: declare EmailMessage, EmailData interfaces at the top
// EmailData must include `authenticated: boolean` (research recommendation: embed
// auth flag in data type rather than a separate route, per Open Question 5)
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
  authenticated: boolean  // false → panel renders Connect state (D-01)
}
```

**PanelProvider class + singleton pattern** (uptime.ts lines 174–293):
```typescript
export class EmailProvider implements PanelProvider<EmailData> {
  readonly id = 'email'
  lastFetchedAt: Date | null = null
  private cachedData: EmailData | null = null

  async fetch(): Promise<EmailData> {
    const auth = await getOAuth2Client()
    if (!isAuthenticated()) {
      return { emails: [], unreadCount: 0, authenticated: false }
    }
    // ... googleapis calls (RESEARCH.md Pattern 3)
    this.lastFetchedAt = new Date()
    return { emails: [...], unreadCount, authenticated: true }
  }

  async getOrFetch(maxAgeMs: number): Promise<EmailData> {
    const now = Date.now()
    if (this.cachedData && this.lastFetchedAt && now - this.lastFetchedAt.getTime() < maxAgeMs) {
      return this.cachedData
    }
    return this.fetch()
  }
}

export const emailProvider = new EmailProvider()
```

**Auth error classification pattern** (from RESEARCH.md Pattern 7):
```typescript
// In the catch block of fetch():
const isAuthErr = msg.includes('invalid_grant') ||
  msg.includes('Token has been expired') ||
  (err as { status?: number }).status === 401
throw new Error(isAuthErr ? 'AUTH_ERROR' : msg)
```

**TTL:** Use `300_000`ms (5 min) for `maxAgeMs` in the route call — matches email poll cadence.

---

### `server/providers/calendar.ts` (provider, request-response) — EXACT ANALOG

**Analog:** `server/providers/uptime.ts` — identical class structure to `EmailProvider`.

**CalendarData type:**
```typescript
export interface CalendarEvent {
  id: string
  title: string
  startDateTime: string | null  // ISO 8601; null for all-day
  startDate: string | null       // YYYY-MM-DD; non-null for all-day
  endDateTime: string | null
  endDate: string | null
  isAllDay: boolean
}

export interface CalendarData {
  events: CalendarEvent[]        // all-day first, then timed chronological; declined filtered
  authenticated: boolean
}
```

**Core fetch pattern** (from RESEARCH.md Pattern 5):
```typescript
const now = new Date()
const timeMin = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
const timeMax = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString()

const res = await calendar.events.list({
  calendarId: 'primary',
  timeMin, timeMax,
  singleEvents: true,   // required for orderBy startTime
  orderBy: 'startTime',
  showDeleted: false,
})

// Filter declined events
const items = (res.data.items ?? []).filter((event) => {
  const selfAttendee = (event.attendees ?? []).find((a) => a.self)
  return selfAttendee?.responseStatus !== 'declined'
})

// Separate all-day from timed
const isAllDay = (e: any) => Boolean(e.start?.date && !e.start?.dateTime)
```

**Config integration:** Read `calendarIds` from `loadConfig().calendarIds` — `AppConfigSchema.calendarIds` already exists in `server/config/schemas.ts` line 13. Default to `['primary']` if the array is empty.

**TTL:** Use `600_000`ms (10 min) in the route call.

---

### `server/routes/email.ts` (route, request-response) — EXACT ANALOG

**Analog:** `server/routes/uptime.ts` (lines 1–33) — copy verbatim, swap provider/type imports.

**Full pattern** (uptime.ts lines 1–33):
```typescript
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
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }

  return c.json(response)
})
```

---

### `server/routes/calendar.ts` (route, request-response) — EXACT ANALOG

**Analog:** `server/routes/uptime.ts` — identical to email route pattern, swap to `calendarProvider` + `CalendarData`, use `getOrFetch(600_000)`.

---

### `server/routes/email-modify.ts` (route, request-response)

**Analog:** `server/routes/agents.ts` (lines 1–26) — POST route, same try/catch envelope, no PanelResponse (returns action result directly).

**Route pattern base** (agents.ts lines 1–26):
```typescript
import { Hono } from 'hono'
export const emailModifyRoute = new Hono()

emailModifyRoute.post('/email/modify', async (c) => {
  const body = await c.req.json()
  // Zod validate: { id: string, action: 'archive' | 'mark-read' | 'apply-label', labelId?: string }
  try {
    const auth = await getOAuth2Client()
    const gmail = google.gmail({ version: 'v1', auth })
    // action dispatch (RESEARCH.md Pattern 4)
    if (body.action === 'archive') {
      await gmail.users.messages.modify({ userId: 'me', id: body.id,
        requestBody: { removeLabelIds: ['INBOX'] } })
    } else if (body.action === 'mark-read') {
      await gmail.users.messages.modify({ userId: 'me', id: body.id,
        requestBody: { removeLabelIds: ['UNREAD'] } })
    } else if (body.action === 'apply-label') {
      await gmail.users.messages.modify({ userId: 'me', id: body.id,
        requestBody: { addLabelIds: [body.labelId] } })
    }
    return c.json({ ok: true })
  } catch (err) {
    return c.json({ ok: false, error: err instanceof Error ? err.message : 'Unknown' }, 500)
  }
})
```

---

### `server/routes/labels.ts` (route, request-response)

**Analog:** `server/routes/agents.ts` — same GET route + try/catch shape.

**Pattern:**
```typescript
export const labelsRoute = new Hono()
labelsRoute.get('/labels', async (c) => {
  try {
    const auth = await getOAuth2Client()
    const gmail = google.gmail({ version: 'v1', auth })
    const res = await gmail.users.labels.list({ userId: 'me' })
    return c.json({ labels: res.data.labels ?? [] })
  } catch (err) {
    return c.json({ labels: [], error: err instanceof Error ? err.message : 'Unknown' }, 500)
  }
})
```

---

### `server/app.ts` (modify — add 4 new routes)

**Analog:** `server/app.ts` (lines 1–21) — add import + `app.route()` for each new route.

**Existing registration pattern** (app.ts lines 1–21):
```typescript
import { authRoute } from './auth/routes.js'
import { emailRoute } from './routes/email.js'
import { emailModifyRoute } from './routes/email-modify.js'
import { labelsRoute } from './routes/labels.js'
import { calendarRoute } from './routes/calendar.js'

app.route('/api', authRoute)
app.route('/api', emailRoute)
app.route('/api', emailModifyRoute)
app.route('/api', labelsRoute)
app.route('/api', calendarRoute)
```

---

### `server/config/schemas.ts` (modify — add Google credential fields)

**Analog:** `server/config/schemas.ts` (lines 24–28) — extend `SecretsConfigSchema` with two new optional fields.

**Existing SecretsConfigSchema** (schemas.ts lines 24–28):
```typescript
export const SecretsConfigSchema = z.object({
  uptimeRobotApiKey: z.string().min(1).optional(),
  anthropicApiKey: z.string().min(1).optional(),
  googleRefreshToken: z.string().min(1).optional(),  // already present — remove if using keychain
})
```

**New fields to add:**
```typescript
googleClientId: z.string().min(1).optional(),
googleClientSecret: z.string().min(1).optional(),
```

Note: `googleRefreshToken` already exists in the schema but the actual refresh token goes to macOS Keychain. The schema field can remain as a fallback escape hatch or be removed — planner's call.

---

### `client/src/lib/api.ts` (modify — add useEmail, useCalendar, useLabels, mutation hooks)

**Analog:** `client/src/lib/api.ts` (lines 99–268) — existing `useUptime`, `useAgents`, `useNotes` hooks.

**Query hook pattern** (api.ts lines 197–204 — useAgents, simplest form):
```typescript
export function useAgents() {
  return useQuery({
    queryKey: ['agents'],
    queryFn: fetchAgents,
    refetchInterval: 60_000,
    staleTime: 0,
  })
}
```

**New hooks to add:**
```typescript
// useEmail — 5 min poll
export function useEmail() {
  return useQuery({
    queryKey: ['email'],
    queryFn: fetchEmail,
    refetchInterval: 300_000,
    staleTime: 290_000,
  })
}

// useCalendar — 10 min poll
export function useCalendar() {
  return useQuery({
    queryKey: ['calendar'],
    queryFn: fetchCalendar,
    refetchInterval: 600_000,
    staleTime: 590_000,
  })
}

// useLabels — long cache; labels rarely change
export function useLabels() {
  return useQuery({
    queryKey: ['labels'],
    queryFn: fetchLabels,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
}
```

**Mutation hook pattern — optimistic update + rollback** (from RESEARCH.md Pattern 6):
```typescript
import { useMutation, useQueryClient } from '@tanstack/react-query'

export function useArchiveEmail() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (messageId: string) =>
      fetch('/api/email/modify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: messageId, action: 'archive' }),
      }),
    onMutate: async (messageId) => {
      await queryClient.cancelQueries({ queryKey: ['email'] })
      const previous = queryClient.getQueryData(['email'])
      queryClient.setQueryData(['email'], (old: EmailPanelResponse) => ({
        ...old,
        data: old.data
          ? { ...old.data, emails: old.data.emails.filter((e) => e.id !== messageId) }
          : old.data,
      }))
      return { previous }
    },
    onError: (_err, _messageId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['email'], context.previous)
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['email'] })
    },
  })
}
// Mirror: useMarkEmailRead, useApplyLabel follow the same onMutate/onError/onSettled shape
```

**Client-side type mirrors** (follow api.ts pattern lines 59–97 — declare interfaces matching server types):
```typescript
export interface EmailMessage { id: string; from: string; subject: string; snippet: string; internalDate: string; isUnread: boolean }
export interface EmailData { emails: EmailMessage[]; unreadCount: number; authenticated: boolean }
export interface EmailPanelResponse { data: EmailData | null; lastFetchedAt: string | null; error: string | null }
// ...same for CalendarEvent, CalendarData, CalendarPanelResponse
```

---

### `client/src/components/panels/EmailPanel.tsx` (component, request-response) — EXACT ANALOG

**Analog:** `client/src/components/panels/AgentsPanel.tsx` (full file, 431 lines) — copy the full structure; the state machine shape is identical.

**Imports pattern** (AgentsPanel.tsx lines 17–26):
```typescript
import { useState } from 'react'
import { Bot, AlertCircle, AlertTriangle } from 'lucide-react'
import { useAgents } from '@/lib/api'
import type { AgentJob } from '@/lib/api'
import { PanelShell } from './PanelShell'
import { AgentsSkeleton } from './PanelSkeletons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
```

**State machine pattern** (AgentsPanel.tsx lines 359–430):
```typescript
export function AgentsPanel() {
  const { data: resp, isLoading, isFetching, isError, refetch } = useAgents()
  const jobs = resp?.data?.jobs ?? []
  const hasData = !isLoading && resp?.data != null && jobs.length > 0
  const contentOpacity = isFetching && hasData ? 0.6 : 1

  return (
    <PanelShell name="AGENTS" Icon={Bot} ...>
      {isLoading ? <AgentsSkeleton /> : (
        <div style={{ opacity: contentOpacity, transition: 'opacity 150ms ease-out' }}>
          {(isError || resp?.error) ? <ErrorBlock onRetry={() => refetch()} />
          : jobs.length === 0 ? <EmptyBlock />
          : <ScrollArea>...</ScrollArea>}
        </div>
      )}
    </PanelShell>
  )
}
```

**EmailPanel additions vs the analog:**
1. **Two new states before ErrorBlock:** check `resp?.data?.authenticated === false` → render `ConnectBlock`; check `resp?.error === 'AUTH_ERROR'` → render `ReconnectBlock`.
2. **Header badge slot:** `PanelShell` does not support a badge slot — render the unread count Badge inline after the `h2` inside the `PanelShell` by wrapping the header content. Use the same `Badge` pattern from `AgentsPanel.tsx` lines 216–229.
3. **Hover-reveal action cluster:** use `useState(false)` + `onMouseEnter`/`onMouseLeave` per `AgentsPanel.tsx` lines 101–106 and `ProjectNotesPanel.tsx` lines 65–66 — same hover toggle pattern.
4. **Import `useArchiveEmail`, `useMarkEmailRead`, `useApplyLabel` mutations** from `@/lib/api`.

**ConnectBlock / ReconnectBlock pattern (adapts ErrorBlock — AgentsPanel.tsx lines 273–314):**
```typescript
// ConnectBlock (pre-auth, D-01)
function ConnectBlock() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', gap: 'var(--space-2)', textAlign: 'center', height: '100%' }}>
      <Mail style={{ width: '16px', height: '16px', color: 'var(--muted-foreground)' }} aria-hidden="true" />
      <p style={{ fontSize: 'var(--text-body)', color: 'var(--foreground)', margin: 0 }}>
        Connect Google to see your email
      </p>
      <Button variant="default" size="sm" onClick={() => { window.location.href = '/api/auth/google' }}
        aria-label="Connect Google account">
        Connect Google
      </Button>
    </div>
  )
}

// ReconnectBlock (token failure, D-02) — same layout, different icon + copy + button variant
function ReconnectBlock() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', gap: 'var(--space-2)', textAlign: 'center', height: '100%' }}>
      <AlertCircle style={{ width: '16px', height: '16px', color: 'var(--status-down)' }} aria-hidden="true" />
      <p style={{ fontSize: 'var(--text-body)', color: 'var(--foreground)', margin: 0 }}>
        Google account disconnected
      </p>
      <p style={{ fontSize: 'var(--text-label)', color: 'var(--muted-foreground)', margin: 0 }}>
        Your session expired or access was revoked. Reconnect to continue.
      </p>
      <Button variant="outline" size="sm" onClick={() => { window.location.href = '/api/auth/google' }}
        aria-label="Reconnect Google account">
        Reconnect Google
      </Button>
    </div>
  )
}
```

**State routing order** (extend AgentsPanel state machine):
```
isLoading       → <EmailSkeleton />
!authenticated  → <ConnectBlock />
AUTH_ERROR      → <ReconnectBlock />
isError         → <ErrorBlock onRetry={refetch} />
emails.length=0 → <EmptyBlock />
else            → <ScrollArea> email rows </ScrollArea>
```

---

### `client/src/components/panels/CalendarPanel.tsx` (component, request-response)

**Analog:** `client/src/components/panels/ProjectNotesPanel.tsx` (full file, 322 lines) — closest structural match (two-section layout with separator, ScrollArea, no mutations).

**Imports pattern** (ProjectNotesPanel.tsx lines 19–29):
```typescript
import { useState } from 'react'
import { FolderOpen, AlertCircle } from 'lucide-react'
import { useNotes } from '@/lib/api'
import type { NoteProject } from '@/lib/api'
import { PanelShell } from './PanelShell'
import { NotesSkeleton } from './PanelSkeletons'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
```

**Separator between sections pattern** (ProjectNotesPanel.tsx lines 299–306):
```typescript
{index < projects.length - 1 && (
  <Separator style={{ background: 'var(--border)', flexShrink: 0, margin: 'var(--space-2) 0' }} />
)}
```

**CalendarPanel additions vs the analog:**
1. Same ConnectBlock / ReconnectBlock states as EmailPanel — reuse same components (or extract to shared file).
2. Two-section layout: all-day events (no ScrollArea, flex: 0 0 auto) above separator above timed events (ScrollArea, flex: 1 1 0).
3. In-progress event detection: client-side, pure comparison on each render — no server flag.
4. Use `CalendarSkeleton` (already in `PanelSkeletons.tsx` lines 201–230).
5. `statusDot="unknown"` when no events; `statusDot` uses `var(--primary)` via a custom token or inline — PanelShell currently only supports `'up'|'down'|'paused'|'unknown'`. Planner should note that the `--primary` dot for calendar/email falls outside these four tokens; the implementation must either extend PanelShell's statusDot prop or render the caption dot manually inside the panel component.

---

### `client/src/components/panels/LabelPicker.tsx` (component, event-driven)

**Analog:** None in codebase. Net-new shadcn `Popover` + `Command` pattern.

**No codebase analog.** This component requires `npx shadcn@latest add popover command` first.

**New pattern (from RESEARCH.md / 04-UI-SPEC.md D-05):**
```typescript
// client/src/components/panels/LabelPicker.tsx
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Command, CommandInput, CommandList, CommandItem, CommandEmpty } from '@/components/ui/command'
import { Check, Tag, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface LabelPickerProps {
  labels: Array<{ id: string; name: string }>
  onSelect: (labelId: string) => void
  senderName: string  // for aria-label
}

export function LabelPicker({ labels, onSelect, senderName }: LabelPickerProps) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Apply label to email from ${senderName}`}
          style={{ height: '24px', fontSize: 'var(--text-label)', color: 'var(--muted-foreground)' }}>
          <Tag style={{ width: '12px', height: '12px' }} />
          Label
          <ChevronDown style={{ width: '10px', height: '10px' }} />
        </Button>
      </PopoverTrigger>
      <PopoverContent style={{ width: '200px', padding: 0 }}
        side="bottom" align="start">
        <Command>
          <CommandInput placeholder="Search labels…" aria-label="Search and select Gmail label" />
          <CommandList>
            <CommandEmpty>No labels found.</CommandEmpty>
            {labels.map((label) => (
              <CommandItem key={label.id} value={label.name}
                onSelect={() => { onSelect(label.id); setOpen(false) }}
                style={{ height: '28px', fontSize: 'var(--text-body)' }}>
                {label.name}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
```

---

## Shared Patterns

### PanelProvider class + singleton (applies to email.ts, calendar.ts)

**Source:** `server/providers/uptime.ts` lines 174–293

Every provider:
1. Implements `PanelProvider<TData>` interface from `server/providers/types.ts`
2. Has `readonly id`, `lastFetchedAt: Date | null`, and a private cache field
3. Exposes `fetch()` (throws on error) and `getOrFetch(maxAgeMs)` (cache-or-fetch)
4. Exports a singleton const: `export const emailProvider = new EmailProvider()`

```typescript
export class EmailProvider implements PanelProvider<EmailData> {
  readonly id = 'email'
  lastFetchedAt: Date | null = null
  private cachedData: EmailData | null = null

  async fetch(): Promise<EmailData> { ... }

  async getOrFetch(maxAgeMs: number): Promise<EmailData> {
    const now = Date.now()
    if (this.cachedData && this.lastFetchedAt && now - this.lastFetchedAt.getTime() < maxAgeMs) {
      return this.cachedData
    }
    return this.fetch()
  }
}
export const emailProvider = new EmailProvider()
```

### Hono route envelope (applies to email.ts, calendar.ts routes)

**Source:** `server/routes/uptime.ts` lines 6–33

```typescript
export const emailRoute = new Hono()
emailRoute.get('/email', async (c) => {
  const response: PanelResponse<EmailData> = { data: null, lastFetchedAt: null, error: null }
  try {
    const data = await emailProvider.getOrFetch(300_000)
    response.data = data
    response.lastFetchedAt = emailProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }
  return c.json(response)
})
```

### Panel state machine (applies to EmailPanel.tsx, CalendarPanel.tsx)

**Source:** `client/src/components/panels/AgentsPanel.tsx` lines 359–430

```typescript
const { data: resp, isLoading, isFetching, isError, refetch } = useEmail()
const hasData = !isLoading && resp?.data != null
const contentOpacity = isFetching && hasData ? 0.6 : 1
// State routing: isLoading → skeleton | !authenticated → ConnectBlock | AUTH_ERROR → ReconnectBlock
// | isError → ErrorBlock | empty → EmptyBlock | else → populated
```

### Hover row background toggle (applies to EmailPanel.tsx email rows, CalendarPanel.tsx event rows)

**Source:** `client/src/components/panels/AgentsPanel.tsx` lines 101–106; `ProjectNotesPanel.tsx` lines 65–66

```typescript
const [isHovered, setIsHovered] = useState(false)
// On the container element:
onMouseEnter={() => setIsHovered(true)}
onMouseLeave={() => setIsHovered(false)}
style={{ backgroundColor: isHovered ? 'var(--accent)' : 'transparent', transition: 'background 120ms ease-out', borderRadius: 'var(--radius-sm)' }}
```

### Error block + empty block (applies to both panel components)

**Source:** `client/src/components/panels/AgentsPanel.tsx` lines 273–355

```typescript
function ErrorBlock({ onRetry }: { onRetry: () => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', gap: 'var(--space-2)', textAlign: 'center', height: '100%' }}>
      <AlertCircle style={{ width: '16px', height: '16px', color: 'var(--status-down)' }} aria-hidden="true" />
      <p style={{ fontSize: 'var(--text-body)', fontWeight: 400, color: 'var(--foreground)', margin: 0 }}>
        Could not load {PANEL_NAME}
      </p>
      <p style={{ fontSize: 'var(--text-label)', color: 'var(--muted-foreground)', margin: 0 }}>
        Check the backend is running, then retry.
      </p>
      <Button variant="outline" size="sm" onClick={onRetry}>Retry Connection</Button>
    </div>
  )
}
```

### Zod config schema extension (applies to schemas.ts modification)

**Source:** `server/config/schemas.ts` lines 24–28

```typescript
export const SecretsConfigSchema = z.object({
  uptimeRobotApiKey: z.string().min(1).optional(),
  anthropicApiKey: z.string().min(1).optional(),
  googleRefreshToken: z.string().min(1).optional(),
  // ADD:
  googleClientId: z.string().min(1).optional(),
  googleClientSecret: z.string().min(1).optional(),
})
```

### Route registration in app.ts

**Source:** `server/app.ts` lines 1–21

```typescript
// Pattern: import → app.route('/api', routeExport)
// New routes follow the exact same form as existing ones — one line each
app.route('/api', authRoute)
app.route('/api', emailRoute)
app.route('/api', emailModifyRoute)
app.route('/api', labelsRoute)
app.route('/api', calendarRoute)
```

### Client-side type mirror pattern

**Source:** `client/src/lib/api.ts` lines 59–97

Each server-side data type is mirrored on the client with a JSDoc comment referencing the server file:
```typescript
/**
 * Client-side mirror of server's EmailMessage (server/providers/email.ts).
 */
export interface EmailMessage { ... }
export interface EmailData { ... }
export interface EmailPanelResponse { data: EmailData | null; lastFetchedAt: string | null; error: string | null }
```

### Separator between sections

**Source:** `client/src/components/panels/ProjectNotesPanel.tsx` lines 299–306

```typescript
<Separator style={{ background: 'var(--border)', flexShrink: 0, margin: 'var(--space-2) 0' }} />
```

---

## No Analog Found

Files with no close codebase match — use RESEARCH.md patterns instead:

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `server/db/schema.ts` | model | CRUD | No Drizzle ORM or SQLite in codebase yet — first DB table |
| `server/auth/oauth.ts` | service | request-response | No OAuth client, no keychain integration in codebase |
| `server/auth/routes.ts` (auth portions) | route | request-response | OAuth redirect + callback routes are net-new; route shell borrows from uptime.ts |
| `client/src/components/panels/LabelPicker.tsx` | component | event-driven | No Popover/Command shadcn components installed yet; first combobox in project |
| `client/src/lib/api.ts` (mutation hooks) | hook | request-response | `useMutation` + optimistic update pattern not yet used; follows TanStack Query v5 onMutate/onError/onSettled contract from RESEARCH.md |

---

## PanelShell statusDot Limitation Note

**Current constraint:** `PanelShell.tsx` (lines 36, 184–193) accepts `statusDot?: 'up' | 'down' | 'paused' | 'unknown'` and maps to `var(--status-${statusDot})`. The Email and Calendar panels need `var(--primary)` (blue) for their active state, which is NOT one of the four status tokens.

**Resolution options (planner's call):**
1. Extend `PanelShell` `statusDot` prop to accept `'primary'` as a fifth value and add `--status-primary: var(--primary)` to CSS, OR
2. Email/Calendar panels pass a custom `captionDot` render prop or override the caption row outside `PanelShell`.

Flag this as a **Wave 0 design decision** — it affects PanelShell (shared component) before EmailPanel and CalendarPanel can be wired.

---

## Metadata

**Analog search scope:** `server/providers/`, `server/routes/`, `server/config/`, `server/index.ts`, `server/app.ts`, `client/src/lib/api.ts`, `client/src/components/panels/`
**Files scanned:** 19 source files (excluding node_modules)
**Pattern extraction date:** 2026-06-17
