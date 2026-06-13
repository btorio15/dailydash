# Architecture Research

**Domain:** Local single-user personal dashboard (multi-source aggregator)
**Researched:** 2026-06-12
**Confidence:** HIGH

## Standard Architecture

### System Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                     BROWSER  (localhost:5173)                    │
│                                                                  │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────┐  │
│  │ Uptime   │ │ Agents   │ │  Email   │ │ Calendar │ │ ...  │  │
│  │  Panel   │ │  Panel   │ │  Panel   │ │  Panel   │ │      │  │
│  └────┬─────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘ └──┬───┘  │
│       │            │            │             │           │      │
│  ┌────┴────────────┴────────────┴─────────────┴───────────┴──┐  │
│  │          TanStack Query  (cache + polling layer)           │  │
│  └──────────────────────────┬──────────────────────────────--─┘  │
└─────────────────────────────┼───────────────────────────────────┘
                              │  fetch /api/*  (Vite dev proxy)
┌─────────────────────────────┼───────────────────────────────────┐
│             LOCAL BACKEND   │   (localhost:4000, Hono/Node)      │
│                             │                                    │
│  ┌──────────────────────────▼────────────────────────────────┐  │
│  │                       Router layer                         │  │
│  │  GET /api/uptime   GET /api/agents   GET /api/email        │  │
│  │  GET /api/calendar GET /api/weather  GET /api/notes        │  │
│  │  POST /api/email/:id/archive   GET /api/meta/last-opened   │  │
│  │  GET /api/auth/google   GET /api/auth/google/callback      │  │
│  └────────────┬──────────────────────────────────────────────┘  │
│               │                                                  │
│  ┌────────────▼──────────────────────────────────────────────┐  │
│  │                   Provider layer                            │  │
│  │  ┌────────────┐ ┌────────────┐ ┌────────────┐             │  │
│  │  │  uptime    │ │  agents    │ │  notes     │             │  │
│  │  │ provider   │ │ provider   │ │ provider   │             │  │
│  │  └─────┬──────┘ └─────┬──────┘ └─────┬──────┘             │  │
│  │  ┌─────┴──────┐ ┌─────┴──────┐ ┌─────┴──────┐             │  │
│  │  │  gmail     │ │ calendar   │ │  weather   │             │  │
│  │  │ provider   │ │ provider   │ │ provider   │             │  │
│  │  └─────┬──────┘ └─────┬──────┘ └─────┬──────┘             │  │
│  │        │              │              │                     │  │
│  │  ┌─────┴──────┐                                           │  │
│  │  │ anthropic  │  (email summarizer)                       │  │
│  │  │ provider   │                                           │  │
│  │  └────────────┘                                           │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │                   Store layer                            │    │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐   │    │
│  │  │  Response    │  │    Auth      │  │    App       │   │    │
│  │  │  Cache       │  │   Tokens     │  │   State      │   │    │
│  │  │ (in-memory   │  │ (~/.config/  │  │ (last-opened │   │    │
│  │  │  Map + TTL)  │  │  dailydash/) │  │  timestamp)  │   │    │
│  │  └──────────────┘  └──────────────┘  └──────────────┘   │    │
│  └─────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────┘
             │              │              │
     ┌───────▼──┐   ┌───────▼──┐   ┌──────▼───────┐
     │UptimeRobot│   │ Google   │   │  Filesystem  │
     │  API v2   │   │  APIs    │   │ ~/.claude/   │
     └───────────┘   └──────────┘   │  jobs/ +     │
                                    │  project dirs│
                                    └──────────────┘
```

### Component Responsibilities

| Component | Responsibility | Implementation |
|-----------|---------------|----------------|
| Panel (React component) | Render data, show loading/error/empty/stale states, trigger manual refresh | React + TanStack Query `useQuery` |
| TanStack Query | Client-side cache, per-panel polling, stale-while-revalidate delivery | `@tanstack/react-query` |
| Hono Router | Route requests to the right provider, handle auth callback routes | Hono on Node 22 |
| Provider | Fetch from one external source, transform to normalized shape, respect TTL | One file per source |
| Response Cache | In-process Map keyed by provider+params, TTL-checked at read time | `node-cache` or plain `Map` |
| Auth Store | Persist Google OAuth tokens (access + refresh) to disk, auto-refresh before expiry | `~/.config/dailydash/tokens.json` |
| App State Store | Persist last-opened timestamp, config overrides | `~/.config/dailydash/state.json` |
| Config/Secrets | Load API keys from `~/.config/dailydash/secrets.json` (gitignored, owner's machine only) | Read on startup, never sent to browser |

---

## Recommended Project Structure

```
dailydash/
├── backend/
│   ├── src/
│   │   ├── server.ts           # Hono app, mounts all routes
│   │   ├── routes/
│   │   │   ├── uptime.ts
│   │   │   ├── agents.ts
│   │   │   ├── email.ts
│   │   │   ├── calendar.ts
│   │   │   ├── weather.ts
│   │   │   ├── notes.ts
│   │   │   └── meta.ts         # /api/meta/* (last-opened, config)
│   │   ├── providers/
│   │   │   ├── types.ts        # ProviderResult<T>, ProviderError shared types
│   │   │   ├── uptime.ts
│   │   │   ├── agents.ts
│   │   │   ├── gmail.ts
│   │   │   ├── calendar.ts
│   │   │   ├── weather.ts
│   │   │   ├── notes.ts
│   │   │   └── anthropic.ts    # Summarization utility
│   │   ├── auth/
│   │   │   ├── google.ts       # OAuth2 flow, token store, auto-refresh
│   │   │   └── middleware.ts   # Attach refreshed credentials to context
│   │   ├── store/
│   │   │   ├── cache.ts        # In-memory response cache with TTL
│   │   │   ├── secrets.ts      # Load secrets from disk, validate presence
│   │   │   └── appState.ts     # last-opened timestamp, read/write
│   │   └── lib/
│   │       └── rateLimit.ts    # Per-provider concurrency guard
│   ├── package.json
│   └── tsconfig.json
│
├── frontend/
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx             # Layout, panel grid
│   │   ├── panels/
│   │   │   ├── PanelShell.tsx  # Shared loading/error/empty wrapper
│   │   │   ├── UptimePanel.tsx
│   │   │   ├── AgentsPanel.tsx
│   │   │   ├── EmailPanel.tsx
│   │   │   ├── CalendarPanel.tsx
│   │   │   ├── WeatherPanel.tsx
│   │   │   ├── NotesPanel.tsx
│   │   │   └── QuickLinksPanel.tsx
│   │   ├── hooks/
│   │   │   └── usePanelQuery.ts  # Thin wrapper around useQuery with panel defaults
│   │   ├── api/
│   │   │   └── client.ts       # Typed fetch helpers for each backend route
│   │   └── components/         # Shared UI atoms (Badge, Card, etc.)
│   ├── vite.config.ts          # proxy: { '/api': 'http://localhost:4000' }
│   ├── package.json
│   └── tsconfig.json
│
└── ~/.config/dailydash/        # Outside repo — never committed
    ├── secrets.json            # API keys (UptimeRobot, Anthropic, weather)
    ├── tokens.json             # Google OAuth access + refresh tokens
    ├── state.json              # last-opened timestamp, user config
    └── config.json             # Project folder paths, quick links
```

### Structure Rationale

- **backend/providers/**: One file per external dependency. Providers are pure functions that take secrets/credentials and return `ProviderResult<T>`. The route layer calls the provider and the cache layer — routes never call external APIs directly.
- **backend/store/**: Separates mutable disk state (tokens, last-opened) from the in-memory cache. Both are co-located so "things that write disk" are auditable in one place.
- **frontend/panels/PanelShell.tsx**: Centralizes loading spinner, error message, empty state, and "last updated" footer. Individual panels only render data — the shell handles the rest.
- **~/.config/dailydash/**: Keeps secrets off the repo root entirely. Using the XDG config convention means secrets survive repo cleans and git checkouts.

---

## Architectural Patterns

### Pattern 1: Provider Contract

Every provider exports a single async function with a consistent signature. The route layer calls `withCache(providerFn, ttlSeconds)`. This makes adding a new panel a three-step operation: write the provider, add a route, add a panel component.

**What:** Uniform interface all data sources implement
**When to use:** Always — this is the core extension point
**Trade-offs:** Slight boilerplate per provider; pays off immediately when a third panel is added

```typescript
// backend/providers/types.ts
export interface ProviderResult<T> {
  data: T;
  fetchedAt: string;       // ISO timestamp, echoed to frontend for "last updated"
  source: string;          // e.g. "uptimerobot", for cache key namespacing
}

export type Provider<T> = () => Promise<ProviderResult<T>>;
```

```typescript
// backend/providers/uptime.ts
import type { Provider, ProviderResult } from './types.js';

export interface UptimeData {
  monitors: Monitor[];
  digest: DownEvent[];     // events since last-opened timestamp
}

export const createUptimeProvider = (apiKey: string, sinceTs: string): Provider<UptimeData> =>
  async () => {
    // POST https://api.uptimerobot.com/v2/getMonitors
    // POST https://api.uptimerobot.com/v2/getAlertContacts (for digest)
    const monitors = await fetchMonitors(apiKey);
    const digest = computeDigest(monitors, sinceTs);
    return { data: { monitors, digest }, fetchedAt: new Date().toISOString(), source: 'uptimerobot' };
  };
```

### Pattern 2: In-Memory Response Cache with TTL

The backend is the only process hitting external APIs. The frontend can request the same panel data multiple times (on mount, on tab focus, on manual refresh). Cache at the backend, not the frontend, so rate limits are respected regardless of how many browser tabs are open.

**What:** A keyed Map that stores `{ value, expiresAt }`. On a cache hit within TTL, return immediately. On miss or stale, call the provider, store result, return.
**When to use:** All providers except local filesystem reads (filesystem is cheap enough to read on each request, though even those benefit from 5-second debounce).
**Trade-offs:** Memory usage is negligible for this use case (7 panels, small payloads). No Redis or SQLite needed.

```typescript
// backend/store/cache.ts
interface CacheEntry<T> { value: T; expiresAt: number; }
const store = new Map<string, CacheEntry<unknown>>();

export async function withCache<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>
): Promise<T> {
  const entry = store.get(key) as CacheEntry<T> | undefined;
  if (entry && Date.now() < entry.expiresAt) return entry.value;
  const value = await fetcher();
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

export function bustCache(key: string) { store.delete(key); }
```

### Pattern 3: Panel Shell — Uniform Frontend States

Every panel is wrapped by `<PanelShell>` which owns the loading/error/empty/stale presentation. Individual panel components receive `data` directly — they never inspect query states themselves.

**What:** Single wrapper component handles all non-data states
**When to use:** Every panel, without exception
**Trade-offs:** Adds one layer of indirection; pays for itself when a design refresh needs to change how all loading states look

```typescript
// frontend/panels/PanelShell.tsx
interface PanelShellProps {
  title: string;
  query: UseQueryResult<unknown>;
  onRefresh?: () => void;
  children: (data: unknown) => React.ReactNode;
}

// Renders spinner on loading, error card on error, empty state on null data,
// children(data) when data is present. Footer shows fetchedAt timestamp.
```

### Pattern 4: Google OAuth on Localhost (One-Time Setup)

Google OAuth for a local app uses the "installed app" / "web server" flow with `http://localhost:4000/api/auth/google/callback` as the redirect URI. The first run opens the consent URL in the browser; on callback the backend exchanges the code for tokens and persists them to `~/.config/dailydash/tokens.json`. Subsequent startups check for a valid (or refreshable) token and skip the consent flow.

**What:** OAuth2 authorization code flow, tokens persisted locally
**When to use:** Gmail and Google Calendar providers on first run and after token expiry
**Trade-offs:** Requires one manual browser step on first run; zero friction after that

```typescript
// backend/auth/google.ts — abbreviated
export async function ensureGoogleAuth(oauth2Client: OAuth2Client) {
  const stored = loadTokens();           // read ~/.config/dailydash/tokens.json
  if (stored?.refresh_token) {
    oauth2Client.setCredentials(stored);
    // googleapis SDK auto-refreshes access token before expiry
    return;
  }
  // First run: print consent URL, wait for callback route to resolve
  const url = oauth2Client.generateAuthUrl({ access_type: 'offline', scope: SCOPES });
  console.log('Open in browser:', url);
}

// GET /api/auth/google/callback
// exchanges code → tokens → saveTokens() → redirect to frontend
```

---

## Data Flow

### Panel Fetch Flow (Normal Case)

```
User opens browser
       ↓
React mounts panel components
       ↓
TanStack Query fires useQuery (key: ['uptime'])
       ↓
frontend/api/client.ts: fetch('/api/uptime')
       ↓  [Vite proxy rewrites to http://localhost:4000/api/uptime]
Hono route handler: GET /api/uptime
       ↓
withCache('uptime', 60_000, uptimeProvider)
       ↓ (on cache miss)
uptimeProvider() — POST api.uptimerobot.com/v2/getMonitors
       ↓
{ data, fetchedAt, source } stored in cache, returned as JSON
       ↓
TanStack Query stores response, marks query fresh
       ↓
Panel re-renders with data; PanelShell shows last-updated time
```

### "Since Last Opened" Digest Flow

```
Backend starts up
       ↓
appState.ts: read ~/.config/dailydash/state.json → { lastOpenedAt: ISO string }
       ↓
Uptime provider is constructed with lastOpenedAt as sinceTs parameter
       ↓
UptimeRobot getMonitors response includes response_times + custom_uptime_ranges
       ↓
computeDigest(monitors, sinceTs):
  filter log entries where datetime >= sinceTs AND status was "down"
  aggregate by monitor: [{ name, downAt, duration, resolvedAt }]
       ↓
Digest returned alongside live monitor statuses in UptimeData
       ↓
On any successful full-page load, backend PATCH /api/meta/last-opened
  writes new timestamp to state.json
  (so next open only shows events after this visit)
```

### Google OAuth Token Refresh Flow

```
Gmail provider called
       ↓
auth/middleware.ts: oauth2Client.getAccessToken()
       ↓ (if access token expired)
googleapis SDK: POST accounts.google.com/o/oauth2/token with refresh_token
       ↓
New access + (possibly) new refresh token received
       ↓
saveTokens() overwrites ~/.config/dailydash/tokens.json
       ↓
API call proceeds with fresh access token
```

### Manual Refresh Flow

```
User clicks refresh button on a panel
       ↓
onRefresh() called (passed from PanelShell)
       ↓
frontend: POST /api/cache/bust?panel=uptime  (or panel-specific endpoint)
       ↓
backend: bustCache('uptime')
       ↓
TanStack Query: queryClient.invalidateQueries({ queryKey: ['uptime'] })
       ↓
useQuery fires immediately, fetching fresh data through provider
```

---

## Polling Cadence by Panel

| Panel | Backend Cache TTL | Frontend Poll Interval | Rationale |
|-------|------------------|----------------------|-----------|
| Uptime | 60 s | 60 s | UptimeRobot free tier: 10 req/min; once/min avoids approaching limit |
| Agents | 10 s | 10 s | Filesystem read, cheap; jobs can change quickly |
| Email | 300 s | 300 s | Gmail API quota; morning reading, not real-time |
| Calendar | 300 s | 300 s | Rarely changes within a session |
| Weather | 600 s | 600 s | Hourly forecast; sub-minute refresh wastes quota |
| Notes | 30 s | 30 s | Filesystem read; user might edit files during session |
| Quick Links | static | none | Config-only, no external fetch |

TanStack Query `refetchIntervalInBackground: false` on all panels — polling stops when the tab is not active, preventing unnecessary API calls when the dashboard is not visible.

---

## Auth / Secrets Layer

### Storage Locations

| Secret | Location | Format | How Loaded |
|--------|----------|--------|------------|
| UptimeRobot API key | `~/.config/dailydash/secrets.json` | `{ "uptimerobot": "u12345-..." }` | `store/secrets.ts` at startup |
| Anthropic API key | `~/.config/dailydash/secrets.json` | `{ "anthropic": "sk-ant-..." }` | Same |
| Weather API key (OpenWeatherMap) | `~/.config/dailydash/secrets.json` | `{ "weather": "..." }` | Same |
| Google OAuth client_id / client_secret | `~/.config/dailydash/secrets.json` | `{ "google": { "client_id": "...", "client_secret": "..." } }` | Used to construct OAuth2Client |
| Google access + refresh tokens | `~/.config/dailydash/tokens.json` | googleapis token object | Read/written by `auth/google.ts` |

### Security Properties

- `~/.config/dailydash/` is never inside the repo — `.gitignore` covers it but the directory is outside the tree anyway.
- Secrets are loaded once at startup into a frozen in-memory object. They are never serialized to HTTP responses.
- The browser never receives tokens. The local backend acts as a BFF (Backend for Frontend): it holds credentials and proxies external APIs; the frontend only ever talks to `localhost:4000`.
- `tokens.json` file permissions should be `600` (set on first write): `fs.chmodSync(path, 0o600)`.

---

## Integration Points

### External Services

| Service | Integration | Rate Limit | Notes |
|---------|-------------|------------|-------|
| UptimeRobot API v2 | POST `api.uptimerobot.com/v2/getMonitors` with API key | 10 req/min (free) | Single call returns all monitors; cache at 60 s stays well under limit |
| Gmail API | `googleapis` Node client, OAuth2, `users.messages.list` + `users.messages.get` | 250 quota units/user/sec | Batch message fetches; limit to 20 unread on first load |
| Google Calendar API | `googleapis` Node client, `events.list` with `timeMin=today` | 10,000 queries/day | Single call for today's events; 300 s TTL is sufficient |
| OpenWeatherMap | GET `api.openweathermap.org/data/2.5/weather` with API key | 60 req/min (free) | 600 s TTL; auto-detect lat/lon via `ip-api.com` or browser Geolocation |
| Anthropic API | `@anthropic-ai/sdk`, `messages.create` | Pay-per-use | Called only on demand (email summary); not polled |
| Filesystem `~/.claude/jobs/` | `fs.readdir` + `JSON.parse(state.json)` | No limit | Enumerate job dirs, read `state.json` per dir; skip dirs without state.json |
| Project notes files | `fs.glob` for `TODO.md`, `.planning/STATE.md` etc. | No limit | Paths configured in `~/.config/dailydash/config.json` |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| Frontend ↔ Backend | HTTP REST over localhost, JSON | Vite proxy in dev; no CORS config needed in dev |
| Route ↔ Provider | Direct TypeScript function call | Routes import providers; no message bus needed at this scale |
| Provider ↔ Cache | `withCache()` wrapping call | Cache is transparent to provider — provider always returns fresh data |
| Backend ↔ Auth Store | `ensureGoogleAuth()` called once at startup; middleware attaches credentials to request context | Token file write is synchronous to avoid partial writes |
| Backend ↔ App State | `appState.ts` read on startup; PATCH endpoint writes last-opened | Atomic write via temp file + rename to avoid corruption |

---

## Suggested Build Order

Dependencies flow from bottom to top. Do not start auth-gated panels until the OAuth flow works end-to-end.

```
Phase 1 — Backend skeleton + Provider contract
  ├── Hono server, /api/health route
  ├── secrets.ts loader + validation on startup
  ├── Provider types (ProviderResult<T>, Provider<T>)
  ├── withCache() implementation
  ├── appState.ts (last-opened read/write)
  └── meta routes: GET /api/meta/config, PATCH /api/meta/last-opened

Phase 2 — Uptime panel (no auth, proves the full stack)
  ├── UptimeRobot provider (getMonitors + digest computation)
  ├── GET /api/uptime route
  ├── Frontend: PanelShell, usePanelQuery hook, UptimePanel
  └── Manual refresh flow (bustCache + invalidateQueries)

Phase 3 — Filesystem panels (no auth, no external quota)
  ├── Agents provider (readdir ~/.claude/jobs/, parse state.json per job)
  ├── Notes provider (glob project dirs from config, read TODO.md / STATE.md)
  ├── GET /api/agents, GET /api/notes
  └── AgentsPanel, NotesPanel

Phase 4 — Google OAuth + Calendar + Email
  ├── auth/google.ts (consent URL, callback route, token persistence)
  ├── Google auth middleware
  ├── Calendar provider + GET /api/calendar
  ├── Gmail provider (list unread, fetch headers) + GET /api/email
  ├── Anthropic provider (summarize email batch) wired into email route
  ├── Email triage mutations (archive, mark-read, label)
  └── CalendarPanel, EmailPanel

Phase 5 — Weather + Quick Links + polish
  ├── Weather provider (OpenWeatherMap, auto-detected location)
  ├── GET /api/weather
  ├── Quick links — config-driven, no provider needed
  └── WeatherPanel, QuickLinksPanel, full dashboard layout polish
```

**Rationale for this order:**
- Phase 1 establishes the contracts everything else implements — no panel can be built cleanly before this exists.
- Phase 2 delivers the highest-priority feature (uptime is the stated core value) and validates the full frontend → backend → external API → cache → panel loop before investing in auth.
- Phase 3 uses only the local filesystem — zero quota risk, fast feedback loop, proves the provider pattern for non-HTTP sources.
- Phase 4 groups both Google-auth-gated panels together so the OAuth plumbing is built once and shared.
- Phase 5 is low complexity and purely additive.

---

## Anti-Patterns

### Anti-Pattern 1: Frontend Calls External APIs Directly

**What people do:** Fetch UptimeRobot / Gmail / OpenWeatherMap directly from React components to skip building a backend.
**Why it's wrong:** Exposes API keys in the browser (visible in devtools network tab), bypasses rate-limit protection (multiple tabs = multiple simultaneous callers), and breaks Google OAuth (refresh tokens cannot be stored securely in the browser).
**Do this instead:** All external calls go through the local backend. The browser only ever talks to `localhost:4000`.

### Anti-Pattern 2: Polling from the Frontend Without Backend Cache

**What people do:** Set a 30-second `refetchInterval` in TanStack Query that hits the external API directly (or through a pass-through proxy that doesn't cache).
**Why it's wrong:** UptimeRobot free tier allows only 10 requests/minute. A 30-second interval is 2 req/min per panel; two browser tabs = 4 req/min; add Gmail and Calendar and you hit quota in minutes.
**Do this instead:** Backend cache absorbs all repeat requests within the TTL window. The frontend can poll aggressively; the backend only calls out when the cache entry is stale.

### Anti-Pattern 3: Storing OAuth Tokens in a .env File

**What people do:** Put `GOOGLE_ACCESS_TOKEN=...` in `.env` and load it with dotenv.
**Why it's wrong:** Access tokens expire in one hour. Refresh tokens are long-lived secrets — committing them to `.env` (or forgetting to gitignore) creates a permanent credential leak.
**Do this instead:** Tokens live in `~/.config/dailydash/tokens.json` outside the repo, written and refreshed by the auth module. The `.env` (if used) holds only static keys like the Google OAuth client_id/client_secret and the UptimeRobot API key — never tokens.

### Anti-Pattern 4: Fetching Last-Opened Digest on Every Poll

**What people do:** Recompute "events since last opened" on every 60-second poll, comparing against a timestamp stored in the browser (localStorage).
**Why it's wrong:** The timestamp must survive browser clears; it needs to be the machine's persistent state, not browser state. Also recomputing a digest on every poll wastes API quota and makes the digest change meaning mid-session.
**Do this instead:** `lastOpenedAt` lives in `~/.config/dailydash/state.json`. The digest is computed once per session load (on `GET /api/uptime`) using the persisted timestamp. The timestamp is only advanced when the frontend explicitly calls `PATCH /api/meta/last-opened` (on successful full-page load). Mid-session polls refresh live monitor status but do not recompute the digest or advance the timestamp.

---

## Scaling Considerations

This is a single-user local app — "scaling" means handling increased panel complexity and future panel additions, not traffic.

| Concern | Now (7 panels) | Future (15+ panels) |
|---------|---------------|---------------------|
| Cache memory | Negligible (< 1 MB) | Still negligible; add per-source max-age if needed |
| Startup time | Fast (secrets load + token check) | Lazy-initialize providers to avoid blocking startup |
| Adding panels | Add provider file + route + panel component | Unchanged pattern; no core modification required |
| Multiple project dirs for notes | Single glob pass | Add pagination in the notes provider response |
| External quota | Easy to stay under with 60 s TTL | Expose TTL as config per provider |

---

## Sources

- UptimeRobot API v2 docs and rate limits: https://uptimerobot.com/api/
- UptimeRobot v3 API announcement: https://uptimerobot.com/blog/introducing-the-uptimerobot-v3-api/
- Google OAuth2 web server flow: https://developers.google.com/identity/protocols/oauth2/web-server
- googleapis Node.js client: https://github.com/googleapis/google-api-nodejs-client
- TanStack Query polling docs: https://tanstack.com/query/latest/docs/framework/react/guides/polling
- Stale-while-revalidate pattern: https://web.dev/articles/stale-while-revalidate
- Backend for Frontend (BFF) pattern: https://auth0.com/blog/the-backend-for-frontend-pattern-bff/
- Fastify vs Hono comparison: https://betterstack.com/community/guides/scaling-nodejs/fastify-vs-express-vs-hono/
- Vite proxy configuration: https://www.rockyourcode.com/how-to-set-a-vite-proxy-to-your-backend/
- Claude API streaming: https://platform.claude.com/docs/en/build-with-claude/streaming
- Claude Code jobs directory: inspected live at `~/.claude/jobs/` (state.json fields: `state`, `tempo`, `intent`, `name`, `cwd`, `inFlight`, `detail`, `output`, `createdAt`, `updatedAt`, `sessionId`)

---
*Architecture research for: dailydash — local single-user personal dashboard*
*Researched: 2026-06-12*
