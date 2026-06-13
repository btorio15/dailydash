# Project Research Summary

**Project:** dailydash
**Domain:** Local single-user personal morning dashboard — multi-source aggregator (Google APIs, UptimeRobot, Claude AI, filesystem, weather)
**Researched:** 2026-06-12
**Confidence:** HIGH

## Executive Summary

Dailydash is a local-only, single-user morning dashboard that aggregates seven data sources into a single browser tab. The critical architectural insight from research is that this cannot be built as a pure SPA: Google OAuth refresh tokens must never touch the browser, filesystem access is a first-class requirement, and all external API keys must stay server-side. The correct architecture is a BFF (Backend for Frontend) pattern — a Vite+React frontend at `localhost:5173` paired with a Hono/Node backend at `localhost:4000`, where the backend holds all secrets and proxies every external API call. The frontend only ever talks to `localhost:4000`.

The recommended stack is purpose-built for this use case: Hono for the backend (TypeScript-native, ultralight, no cloud overhead), React 19 + shadcn/ui for the UI, TanStack Query for per-panel polling with `refetchInterval`, Drizzle ORM + better-sqlite3 for typed local persistence, and keyring-node (macOS Keychain) for secure OAuth token storage. The five-phase build order from ARCHITECTURE.md flows from infrastructure contracts (Phase 1) through the stated core feature — uptime digest (Phase 2) — through filesystem panels (Phase 3), OAuth-gated panels (Phase 4), and finishing polish (Phase 5). This ordering is driven by hard dependencies: no panel can be built cleanly before provider contracts exist; OAuth work should be deferred until non-auth panels validate the architecture end-to-end.

The top risks are all well-understood and preventable with upfront decisions: Google OAuth must be published to "In production" status (not "Testing") before the first token is stored or it will expire every 7 days; all secrets must be stored outside the repo directory before any auth code is written; and Claude AI email summarization must be gated on new-mail detection rather than the auto-refresh timer, or costs will be unbounded. The prompt injection risk from email content is real and requires structural delimiters in every Claude summarization call. None of these risks requires architectural rework — they require discipline in the scaffold and OAuth phases.

---

## Key Findings

### Recommended Stack

The backend requires Node.js 20+ with Hono as the HTTP layer, better-sqlite3 + Drizzle ORM for typed local persistence, and `keyring-node` (not the deprecated `keytar`) for macOS Keychain integration. The frontend uses Vite 8 with the `@tailwindcss/vite` plugin (Tailwind v4 — no `tailwind.config.js` needed), React 19, shadcn/ui components, TanStack Query v5 for polling, and Zustand for lightweight UI-only state. Recharts handles uptime sparklines. Framer Motion is included for animation polish on a daily-use tool. All package versions are verified from the npm registry as of 2026-06-12.

**Core technologies:**
- **Hono 4.12.25**: Backend HTTP layer — TypeScript-native, < 14KB, no cloud coupling, built-in CORS/JWT middleware
- **React 19.2.7 + Vite 8.0.16**: Frontend — concurrent rendering, fastest HMR, built-in dev proxy to Hono
- **shadcn/ui + Tailwind CSS 4.3.1**: UI components — repo-owned components, Radix primitives, CSS-variable theming, dark mode
- **TanStack Query 5.101.0**: Per-panel polling — `refetchInterval`, `refetchIntervalInBackground: false`, stale-while-revalidate
- **Drizzle ORM 0.45.2 + better-sqlite3 12.10.0**: Local persistence — synchronous SQLite, typed schema, zero binary overhead
- **keyring-node 1.0.1**: Secret storage — macOS Keychain, 100% API-compatible replacement for deprecated keytar
- **googleapis 173.0.0**: Gmail + Calendar OAuth2 client — handles token auto-refresh, typed API methods
- **@anthropic-ai/sdk 0.104.1**: Claude AI email summarization — server-side only, never in browser
- **node-cron 4.2.1**: Backend scheduled jobs — last-opened writes, cache pre-warming
- **open-meteo**: Weather API — no API key, no rate-limit gotchas, free for non-commercial use

**Do not use:** Pure SPA (no backend), Electron, Next.js, original keytar (deprecated), Prisma (cloud-designed), Redux, WebSockets.

### Expected Features

**Must have (table stakes):**
- Uptime panel: current monitor status (up/down/paused) + "since last opened" down-event digest
- Agent status: local Claude Code jobs from `~/.claude/jobs/` (state, name, elapsed time, pins)
- Email panel: unread list with subject/sender/snippet + archive and mark-as-read triage actions
- Gmail OAuth flow (shared with Calendar)
- Calendar panel: today's events in time order
- Weather: current conditions + today's high/low (Open-Meteo, no API key)
- Project notes: scan `TODO.md` + `.planning/STATE.md` in configured directories
- Quick links: configurable link grid
- Per-panel error/empty states, last-updated indicators, manual refresh per panel
- Dark mode via `prefers-color-scheme` (CSS custom properties only; no theme switcher)

**Should have (competitive/differentiators):**
- Email: AI summary per message via Claude (high value; ship after base triage works)
- Agent status: timeline last-line preview from `timeline.jsonl`; pinned jobs prominent
- Uptime: 7-day uptime % badge (one parameter addition to same API call)
- Uptime: response time sparklines (Recharts)
- Calendar: next-event countdown; video link extraction from event description
- Auto-refresh on tab focus using `visibilitychange`

**Defer (v2+):**
- Email priority AI classification (needs tuning after base AI summary ships)
- Weather hourly precipitation chart
- Panel drag-to-reorder
- Task-tool sync (Linear, GitHub Issues) — explicitly deferred in PROJECT.md
- Additional calendar IDs

**Anti-features (do not build):** WebSocket real-time uptime, email compose/send, full email body rendering in panel, push desktop notifications, multi-user/login.

### Architecture Approach

The architecture uses a strict Provider pattern: every data source is a typed `Provider<T>` function with a uniform `ProviderResult<T>` return shape. Route handlers call `withCache(provider, ttlMs)` — they never call external APIs directly. A `PanelShell` React component owns all non-data states (loading, error, empty, stale) so individual panel components only render data. Secrets and OAuth tokens live in `~/.config/dailydash/` (outside the repo) — never in the project tree. The backend is the only process with credentials; the browser receives only aggregated panel data.

**Major components:**
1. **Hono Router** — maps `/api/*` routes to providers; handles Google OAuth callback; exposes cache-bust endpoint
2. **Provider layer** — one file per external source (`uptime.ts`, `gmail.ts`, `calendar.ts`, `weather.ts`, `agents.ts`, `notes.ts`, `anthropic.ts`); pure functions, no side effects
3. **In-memory cache (`withCache`)** — `Map<string, {value, expiresAt}>`; absorbs all repeat frontend requests within TTL; no Redis/SQLite needed at this scale
4. **Auth store** — `~/.config/dailydash/tokens.json` (`chmod 600`); googleapis `OAuth2Client` auto-refreshes access tokens before expiry
5. **App state store** — `~/.config/dailydash/state.json`; `lastOpenedAt` (UTC ms); written atomically (temp file + rename) only after successful fetch
6. **TanStack Query layer** — per-panel `useQuery` with `refetchInterval`; `refetchIntervalInBackground: false` to suppress background-tab polling
7. **PanelShell** — centralized loading/error/empty/stale presentation; all panels wrap with this; footer shows `fetchedAt` timestamp

### Critical Pitfalls

1. **Google OAuth "Testing" mode 7-day token expiry** — Publish the OAuth consent screen to "In production" before the first real token is stored. For a personal app you are the only user — no Google verification review is required. Staying in Testing mode guarantees a broken dashboard every 7 days.

2. **API keys and tokens committed to the repository** — Create `.gitignore` entries for `.env`, `tokens.json`, `credentials/`, and `*.credentials.json` before writing any auth code. Store all secrets in `~/.config/dailydash/` (outside the repo tree). Run `git log --all -p | grep -E "(sk-ant|ya29|refresh_token)"` before first push.

3. **Claude API called on every auto-refresh** — Gate summarization on new-unread-count change, not on the polling timer. Cache summaries server-side with a 30-minute TTL. Pause all polling on `visibilitychange: hidden`. Left unchecked, this generates thousands of API calls per day and unbounded cost.

4. **UptimeRobot rate limit (10 req/min free tier)** — Fetch all monitors in a single `getMonitors` call with `logs=1` and `response_times=1` parameters. Cache the response for 60 seconds on the backend. Never poll faster than 60 seconds; never make per-monitor requests.

5. **Prompt injection via email body** — Wrap all email content in `<email_content>` structural delimiters in the Claude prompt. Prepend a system instruction to ignore instructions found inside that section. Strip HTML from email bodies before sending to Claude. Do not wire Claude to any outbound tool (send, forward, HTTP).

---

## Implications for Roadmap

Based on the combined research, the build order is driven by three hard constraints: (1) provider contracts must exist before any panel is built; (2) OAuth should be deferred until non-auth panels validate the architecture; (3) security decisions must precede the first commit.

### Phase 1: Foundation — Scaffold, Secrets, and Provider Contracts

**Rationale:** Nothing else can be built cleanly without this. The Provider pattern, cache layer, secrets loader, and app state store are the contracts every subsequent phase depends on. This phase also forces all the security decisions (gitignore, storage paths, `chmod 600`) before any secrets exist to leak.

**Delivers:** Running Vite + Hono pair; `/api/health` endpoint; `withCache()` utility; `ProviderResult<T>` type contract; secrets loaded from `~/.config/dailydash/` on startup with validation; `appState.ts` read/write; `PanelShell` React component; `usePanelQuery` hook.

**Addresses:** Scaffolding for all 7 panels; dark mode CSS variables; monorepo structure.

**Avoids:** API key leakage (BFF from day one), token commits (gitignore before first commit), frontend-calling-external-APIs anti-pattern.

**Research flags:** Standard patterns — no deeper research needed.

### Phase 2: Uptime Panel (Core Value, No Auth)

**Rationale:** Uptime is the stated core value proposition of the dashboard. It requires no OAuth, only a single API key, and exercises the complete frontend to backend to external API to cache to panel loop. Shipping this first validates the architecture before investing in OAuth complexity.

**Delivers:** UptimeRobot provider (`getMonitors` with `logs=1`, `custom_uptime_ratio`, `response_times`); "since last opened" digest (reads `lastOpenedAt` from appState, computes down-event summary); `GET /api/uptime`; `UptimePanel` with status badges, digest section; manual refresh flow (cache bust + `invalidateQueries`); `lastOpenedAt` written after successful load.

**Addresses:** Uptime status + digest (P1); last-updated indicators; manual refresh.

**Avoids:** Rate-limit pitfall (60s TTL, batched single call); last-opened timestamp bugs (UTC ms, null-check first-open defaults to 24h, 7-day cap).

**Research flags:** Standard patterns — UptimeRobot API is well-documented; digest logic is straightforward.

### Phase 3: Filesystem Panels (Agents + Project Notes)

**Rationale:** Both panels use only the local filesystem — zero quota risk, no OAuth, fast feedback loop. Agents is the second-highest priority feature for the owner. This phase proves the provider pattern for non-HTTP sources before committing to OAuth complexity.

**Delivers:** Agents provider (readdir `~/.claude/jobs/`, Zod-validated `state.json`, `timeline.jsonl` last-line, pins from `pins.json`); Notes provider (glob configured project dirs for `TODO.md` + `.planning/STATE.md`, async FS, 5-min cache TTL, exclude `node_modules/`); `GET /api/agents`, `GET /api/notes`; `AgentsPanel`, `NotesPanel`.

**Addresses:** Agent status local jobs (P1); job name, elapsed time, pinned jobs; project notes scan + unchecked TODOs.

**Avoids:** `state.json` schema instability (Zod validation with fallback per job, optional chaining throughout); filesystem event-loop blocking (async FS only, bounded depth, cache results).

**Research flags:** Agent status schema is internal/undocumented — add Zod validation with graceful degradation. Standard filesystem glob patterns otherwise.

### Phase 4: Google OAuth + Email + Calendar

**Rationale:** Both panels share the same Google OAuth flow, so the plumbing cost is paid once. Email is the highest-complexity panel (OAuth, message fetching, AI summarization, triage mutations). Grouping Gmail and Calendar together means one OAuth consent screen, one token store, one auth middleware.

**Delivers:** `auth/google.ts` — consent URL generation, callback route, token persistence to `~/.config/dailydash/tokens.json` (chmod 600), auto-refresh via googleapis SDK; `GET /api/auth/google`, `GET /api/auth/google/callback`; Calendar provider (`events.list` today's window); Gmail provider (unread list via `messages.list`, message headers via `messages.get format=metadata`); Anthropic provider (Claude summarization with structural delimiters, HTML-stripped bodies, summary cache 30 min, gated on new-mail count); email triage mutations (`POST /api/email/:id/archive`, `POST /api/email/:id/read`); `EmailPanel`, `CalendarPanel`.

**Addresses:** Gmail OAuth (P1); email unread list + triage actions (P1); calendar today's events (P1); AI summary per message (P2).

**Avoids:** OAuth Testing mode 7-day expiry (publish to Production before first token); restricted scope confusion (request `gmail.modify`, not `gmail.readonly`); prompt injection (structural delimiters + HTML strip); runaway Claude costs (30-min summary cache, new-mail gating, `visibilitychange` pause).

**Research flags:** Google OAuth "In production" status must be manually verified in Google Cloud Console — do not skip. AI summarization prompt needs red-team testing with adversarial email body before shipping. Otherwise well-documented patterns.

### Phase 5: Weather, Quick Links, and Dashboard Polish

**Rationale:** Both weather and quick links are low-complexity additions. Weather uses Open-Meteo (no API key, no quota risk). Quick links are static config rendering. This phase completes the full 7-panel layout and applies dashboard-wide polish.

**Delivers:** Weather provider (Open-Meteo, browser geolocation for coordinates, current + daily high/low, 10-min cache TTL); `GET /api/weather`; `WeatherPanel`; `QuickLinksPanel` (config-driven, static render); full panel grid layout in `App.tsx`; Framer Motion panel stagger animations; `visibilitychange` auto-refresh; keyboard shortcut `r` for refresh-all; `AgentsPanel` adaptive polling (15s while active, 60s when all idle).

**Addresses:** Weather current + forecast (P1); quick links (P1); auto-refresh on focus (P2); panel animations; empty states for all panels.

**Avoids:** Background tab polling (visibilitychange pauses all intervals).

**Research flags:** Standard patterns — Open-Meteo is zero-auth and well-documented. No research needed.

### Phase Ordering Rationale

- Phase 1 before everything: Provider contracts and secrets handling cannot be retrofitted cleanly.
- Phase 2 before OAuth: Validates the full stack loop on the highest-priority feature with zero auth complexity.
- Phase 3 before Phase 4: Filesystem panels have no quota risk — they catch architecture bugs cheaply.
- Phase 4 groups both Google panels: OAuth plumbing is written once; both panels share the auth middleware, token store, and `googleapis` client.
- Phase 5 last: Purely additive, no blockers, no risk.

### Research Flags

Phases likely needing deeper research during planning:

- **Phase 4 (OAuth):** Google OAuth "In production" publishing status must be manually verified in Google Cloud Console before implementation begins. The 7-day Testing mode expiry is a hard blocker that cannot be caught by testing. Also: red-team the Claude summarization prompt before Phase 4 ships.
- **Phase 3 (Agents):** Claude Code `state.json` schema is internal and undocumented. Research the current schema at `cliVersion` time and implement Zod validation from the start — do not defer schema hardening.

Phases with standard patterns (skip research-phase):

- **Phase 1 (Scaffold):** Hono + Vite monorepo setup is well-documented; BFF pattern is established.
- **Phase 2 (Uptime):** UptimeRobot API is fully documented; caching and digest patterns are standard.
- **Phase 5 (Weather/Links):** Open-Meteo is zero-auth; quick links are static; no novel patterns.

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All versions verified via npm registry; official docs cross-checked for Hono, shadcn/ui, TanStack Query, Drizzle, googleapis |
| Features | HIGH | UptimeRobot API capabilities verified against official docs; Gmail/Calendar API verified; `state.json` schema verified by direct filesystem inspection on owner's machine |
| Architecture | HIGH | Provider contract, BFF pattern, and polling/cache model are well-established patterns; data flows verified against API docs |
| Pitfalls | HIGH | Google OAuth Testing-mode expiry verified against official Google support docs and community reports; rate limits from official UptimeRobot blog; prompt injection from OWASP and primary research |

**Overall confidence:** HIGH

### Gaps to Address

- **keyring-node maturity:** Confidence is MEDIUM — documentation exists only as a GitHub README with no formal docs site. Verify NAPI bindings work on the target Node version before the Phase 1 scaffold is finalized. Fallback: `~/.config/dailydash/secrets.json` with `chmod 600` is an acceptable alternative for a local-only personal tool.
- **Gmail `historyId` incremental sync:** PITFALLS.md flags `historyId` as the correct approach for avoiding full-inbox fetches after ~50 unread/day, but v1 uses a simpler `messages.list?q=is:unread` approach. Decide upfront whether to ship with full-inbox fetch (simpler) or incremental sync (correct at scale) — this is a Phase 4 implementation decision.
- **Deployed agent HTTP endpoints:** The schema for deployed agents is undefined — no standard exists. FEATURES.md recommends adopting `{status, last_seen}` as a convention. This needs to be a deliberate design decision at the start of Phase 3, not discovered mid-implementation.
- **Claude Code `state.json` schema currency:** The schema was verified at `cliVersion 2.1.175` (2026-06-12). It is an internal API and can change on any Claude Code update. Zod validation must be in place from day one of Phase 3.

---

## Sources

### Primary (HIGH confidence)

- npm registry — all package versions verified 2026-06-12
- https://hono.dev/docs/getting-started/nodejs — Hono Node.js setup
- https://ui.shadcn.com/docs/installation/vite — shadcn/ui Vite + Tailwind v4 setup
- https://tanstack.com/query/latest/docs/framework/react/guides/polling — TanStack Query polling
- https://orm.drizzle.team/docs/get-started-sqlite — Drizzle + better-sqlite3
- https://open-meteo.com — free weather API, no key required
- https://uptimerobot.com/api/ — UptimeRobot API v2 rate limits and monitor parameters
- https://developers.google.com/workspace/gmail/api — Gmail API scopes, quota, message operations
- https://developers.google.com/identity/protocols/oauth2/web-server — Google OAuth2 web server flow
- https://support.google.com/cloud/answer/15549945 — Google OAuth Testing vs Production publishing status
- https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html — Prompt injection prevention
- `~/.claude/jobs/` direct filesystem inspection on owner's machine (cliVersion 2.1.175)

### Secondary (MEDIUM confidence)

- https://github.com/Brooooooklyn/keyring-node — keyring-node NAPI replacement for keytar (GitHub README only)
- https://nango.dev/blog/google-oauth-invalid-grant-token-has-been-expired-or-revoked/ — OAuth invalid_grant explanation
- https://auth0.com/blog/the-backend-for-frontend-pattern-bff/ — BFF pattern rationale
- https://blog.gitguardian.com/stop-leaking-api-keys-the-backend-for-frontend-bff-pattern-explained/ — BFF security rationale
- WebSearch: Hono vs Express 2025 benchmarks

### Tertiary (LOW confidence)

- ip-api.com HTTP-only free geolocation (45 req/min) — confirmed by testing, no formal SLA

---

*Research completed: 2026-06-12*
*Ready for roadmap: yes*
