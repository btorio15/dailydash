# Roadmap: dailydash

## Overview

dailydash starts with the infrastructure contracts AND the design system that every panel depends on (Phase 1), then delivers its core value — site uptime status and the "since you last opened it" digest — as the first working end-to-end panel (Phase 2). Filesystem-only panels (Agents and Project Notes) come next to prove the provider pattern without OAuth risk (Phase 3). Google OAuth is then introduced once, shared by Email and Calendar (Phase 4, highest-risk phase). Weather, Quick Links, and dashboard-wide polish complete the full 7-panel layout (Phase 5).

**UI workflow:** Every frontend phase runs `/gsd:ui-phase N` to produce a `UI-SPEC.md` design contract before planning, and `/gsd:ui-review N` after execution, ensuring per-panel visual quality inherits the Phase 1 design system. Phase 1 itself establishes that design system — all tokens, primitives, and motion language — so every subsequent phase has a single visual source of truth to inherit from.

## Phases

**Phase Numbering:**

- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Foundation & Design System** - BFF skeleton, provider contracts, secrets handling, local persistence, and the up-front design system that governs every panel (completed 2026-06-13)
- [x] **Phase 2: Uptime Panel** - Core value delivered end-to-end: live monitor status + "since last opened" digest (completed 2026-06-16)
- [x] **Phase 3: Filesystem Panels** - Agents and Project Notes panels using only the local filesystem (completed 2026-06-17)
- [x] **Phase 4: Google OAuth + Email + Calendar** - Highest-risk phase: OAuth flow, Gmail triage, Calendar events (completed 2026-06-17)
- [x] **Phase 5: Weather, Quick Links + Polish** - Remaining panels and full dashboard layout polish (completed 2026-06-19)

## Phase Details

### Phase 1: Foundation & Design System

**Goal**: The Hono + Vite + React scaffold runs locally, all secrets are handled securely off-disk, provider contracts exist, and app state persistence is wired — AND a deliberate design system is established: color tokens, typography scale, spacing, light/dark theming via CSS variables, shadcn/ui + Tailwind v4 component primitives, a responsive dashboard grid, and a motion/interaction language. Every subsequent panel inherits this system, so the full dashboard looks and feels like one polished product from day one.
**Mode:** mvp
**Depends on**: Nothing (first phase)
**Requirements**: FND-01, FND-02, FND-03, FND-04, FND-05, UX-04, UX-05, UX-08
**Success Criteria** (what must be TRUE):

  1. User can run a single start command and open dailydash in a browser to see a cohesive, visually polished dashboard shell — all panel slots rendered using the design system's grid, typography, and spacing — with named placeholder panels that reflect the final layout
  2. The browser never makes requests to any external API — all `/api/*` routes are served from the local Hono backend
  3. API keys loaded from `~/.config/dailydash/secrets.json` are confirmed absent from any git-tracked file and absent from any browser network response
  4. The dashboard respects the OS `prefers-color-scheme` setting and renders correctly in both light and dark mode using CSS variable-based design tokens, without a manual toggle; switching OS theme live re-renders the shell without a page reload
  5. A `lastOpenedAt` timestamp is written to `~/.config/dailydash/state.json` on each successful dashboard load and survives a server restart
  6. A design token reference exists (CSS custom properties for color, spacing, radius, typography, and shadow) and all shell components exclusively use those tokens — no hard-coded hex values or magic numbers anywhere in the codebase
  7. Panel entry animations (fade + stagger via Framer Motion) and interactive state transitions (hover, focus, loading skeleton) match a documented motion language, making the dashboard feel alive without being distracting

**Plans**: 3 plans (Walking Skeleton)
Plans:
**Wave 1**

- [x] 01-01-PLAN.md — Monorepo + Hono BFF: Zod config/secrets loaders, /api/load atomic state write, /api/status, provider contract, Wave 0 test infra (FND-02/03/04/05)

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 01-02-PLAN.md — Vite/React client + design system: token CSS, dark-first media-query theming, @theme inline, shimmer, shadcn primitives (UX-04, UX-08)

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 01-03-PLAN.md — Themed shell slice: 7 placeholder panels, 3-col bento grid, Framer Motion stagger, TanStack Query /api/load wiring (FND-01, UX-05, UX-08)

**UI hint**: yes

### Phase 2: Uptime Panel

**Goal**: The uptime panel is fully working end-to-end — every UptimeRobot monitor's live status is visible, the "since you last opened dailydash" down-event digest is displayed, and the full frontend-to-backend-to-external-API-to-cache-to-panel loop is proven.
**Mode:** mvp
**Depends on**: Phase 1
**Requirements**: UP-01, UP-02, UP-03, UX-01, UX-02, UX-03
**Success Criteria** (what must be TRUE):

  1. User sees the current up/down/paused state and name for every UptimeRobot monitor without refreshing the page
  2. User sees a digest of any down or recovery events that occurred since they last opened dailydash, with durations; on a clean session the digest reads "No outages since you last opened dailydash"
  3. The panel shows a loading state while fetching, an error state (with retry button) if the UptimeRobot API fails, and an empty state if no monitors exist — without blocking any other panel
  4. User sees a "last updated" relative timestamp on the uptime panel and can trigger a manual refresh that fetches fresh data without a full page reload
  5. The backend fetches all monitors in a single batched API call and caches the response for 60 seconds, so repeated frontend polls never exceed UptimeRobot's rate limit

**Plans**: 5 plans (MVP vertical slice)
Plans:
**Wave 1**

- [x] 02-01-PLAN.md — format.ts utilities + Wave 0 tests: relative "Updated Nm ago" timestamp, outage duration, recovery-time formatting (UX-02)
- [x] 02-02-PLAN.md — UptimeProvider + Wave 0 tests: status-code mapping, down-first sort, since-last-opened digest (incl. ongoing-outage edge case), 60s getOrFetch cache (UP-01, UP-02, UP-03)

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 02-03-PLAN.md — /api/uptime Hono route + app.ts registration + Wave 0 tests: PanelResponse envelope, lastOpenedAt validation, config-state + secret-leakage guard (UP-03)
- [x] 02-04-PLAN.md — useUptime TanStack Query hook: 60s polling, lastOpenedAt query key, refetch() for manual refresh (UP-03, UX-03)

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 02-05-PLAN.md — UptimePanel two-section component (6 states) + PanelShell live props + grid wiring + Wave 0 tests: live monitor list, digest, loading/error/config/empty states, caption timestamp, manual refresh (UP-01, UP-02, UX-01, UX-02, UX-03)

**UI hint**: yes

### Phase 3: Filesystem Panels

**Goal**: The Agents panel and the Project Notes panel are fully working, reading only from the local filesystem with no external API calls or OAuth dependency.
**Mode:** mvp
**Depends on**: Phase 2
**Requirements**: AG-01, AG-02, AG-03, NT-01, NT-02
**Success Criteria** (what must be TRUE):

  1. User sees each local Claude Code job from `~/.claude/jobs/` with its state (running / blocked / done / stopped / failed), name, and last-updated time; pinned jobs appear first and running jobs show elapsed time
  2. A malformed or partial `state.json` file causes that job to degrade gracefully (shown with an "unreadable" indicator) instead of crashing the entire Agents panel
  3. User sees, per configured project directory, the project name, current GSD status/phase, and last activity date sourced from `.planning/STATE.md`
  4. User sees the first few unchecked TODO items from each project's `TODO.md` file

**Plans**: 5 plans (MVP vertical slices: Agents end-to-end, Project Notes end-to-end, Playwright MCP UAT)
Plans:
**Wave 1**

- [x] 03-01-PLAN.md — AgentsProvider + Wave 0 tests: state.json Zod validation, pinned/state ordering, 24h recency filter, degrade-don't-crash for missing/malformed files (AG-01, AG-02, AG-03)
- [x] 03-02-PLAN.md — NotesProvider + Wave 0 tests: STATE.md frontmatter parse (status/phase/last-activity + milestone sentinel), first-3 unchecked TODO extraction with fallback, per-project degrade (NT-01, NT-02)

**Wave 2** *(blocked on Wave 1)*

- [x] 03-03-PLAN.md — Agents slice frontend: /api/agents route + app.ts, useAgents hook, AgentsPanel (5 states, job-row anatomy, UNREADABLE row, elapsed) + grid wiring + tests (AG-01, AG-02, AG-03)

**Wave 3** *(blocked on Wave 2 — shares app.ts/api.ts/DashboardGrid)*

- [x] 03-04-PLAN.md — Notes slice frontend: /api/notes route + app.ts, useNotes hook, ProjectNotesPanel (5 states, project-block anatomy, No status/No TODOs degrade) + grid wiring + tests (NT-01, NT-02)

**Wave 4** *(blocked on Wave 3)*

- [x] 03-05-PLAN.md — Playwright MCP UAT: seed fixtures, assert SC1-SC4 via accessibility snapshot, capture screenshot evidence, teardown, blocking human sign-off (AG-01, AG-02, AG-03, NT-01, NT-02)

**UI hint**: yes

### Phase 4: Google OAuth + Email + Calendar

**Goal**: A one-time Google OAuth flow is completed, granting Gmail modify and Calendar read access; the Email panel shows unread mail with triage actions; the Calendar panel shows today's events.

> **Risk flag:** This is the highest-risk phase. The Google OAuth consent screen MUST be published to "In production" status in Google Cloud Console before the first real token is stored — staying in "Testing" mode causes all refresh tokens to expire every 7 days. Email content must be treated as untrusted input; all Claude summarization calls must wrap email content in structural delimiters to prevent prompt injection.

**Mode:** mvp
**Depends on**: Phase 3
**Requirements**: AUTH-01, AUTH-02, EM-01, EM-02, EM-03, EM-04, EM-05, CL-01
**Success Criteria** (what must be TRUE):

  1. User completes a one-time OAuth consent in the browser on localhost; on all subsequent dashboard opens the user is already authenticated with no re-consent required, and access tokens refresh automatically in the background
  2. User sees a list of unread inbox emails with sender, subject, and snippet, plus the total unread count
  3. User can archive an email, mark it as read, or apply a Gmail label directly from the dashboard panel, and the action is reflected without a page reload
  4. User sees today's Google Calendar events in chronological order with start time and title

**Plans**: 6 plans (Wave 0 foundation + OAuth slice + Email slice + Calendar slice)
Plans:
**Wave 1**

- [x] 04-01-PLAN.md — Foundation: fix package.json deps + install (googleapis, @napi-rs/keyring, better-sqlite3, drizzle); first SQLite DB (google_tokens + startup migration); secrets schema Google fields; PanelShell primary dot; 7 RED test stubs (AUTH-01, AUTH-02, EM-01..05, CL-01)
- [x] 04-02-PLAN.md — Google Cloud Console setup checklist: enable APIs, publish consent screen to In Production, create Web OAuth client, store client credentials (human-action, blocking) (AUTH-01)

**Wave 2** *(blocked on Wave 1)*

- [x] 04-03-PLAN.md — OAuth slice: OAuth2Client singleton + token persistence (refresh→Keychain, access→SQLite, on(tokens) auto-refresh); /api/auth/google + /callback + /status routes + app.ts (AUTH-01, AUTH-02)

**Wave 3** *(blocked on Wave 2)*

- [x] 04-04-PLAN.md — Email backend slice: EmailProvider (~25 unread + true count via labels.get INBOX); GET /api/email; POST /api/email/modify (archive/mark-read/apply-label); GET /api/labels; app.ts (EM-01..05)

**Wave 4** *(blocked on Wave 3 — backend endpoints)*

- [x] 04-05-PLAN.md — Email frontend slice: useEmail/useLabels + optimistic triage mutations; popover+command LabelPicker; EmailPanel (7 states, Connect/Reconnect, hover actions); grid wiring (EM-01..05)

**Wave 5** *(blocked on Wave 4 — shares api.ts/DashboardGrid)*

- [x] 04-06-PLAN.md — Calendar slice: CalendarProvider (today, declined filtered, all-day pinned, time-ordered) + /api/calendar + app.ts; useCalendar; CalendarPanel (7 states, 12h times, in-progress highlight); grid wiring (CL-01)
**UI hint**: yes

### Phase 5: Weather, Quick Links + Polish

**Goal**: The Weather and Quick Links panels complete the full 7-panel dashboard, and the overall layout is polished, cohesive, and pleasant for daily use.
**Mode:** mvp
**Depends on**: Phase 4
**Requirements**: WX-01, WX-02, QL-01
**Success Criteria** (what must be TRUE):

  1. User sees the current temperature and weather conditions for their auto-detected location, plus today's high and low, without configuring any coordinates or API key
  2. User sees a grid of configurable quick links that open in a new tab, driven entirely by their local config file
  3. All seven panels are visible in one cohesive dashboard layout that is visually polished and pleasant to open every morning

**Plans**: 3 plans (MVP vertical slices: Weather end-to-end, Quick Links end-to-end, cross-cutting polish + UAT)
Plans:
**Wave 1**

- [x] 05-01-PLAN.md — Weather slice: WeatherProvider (ip-api→open-meteo, 10-min cache, config location override) + GET /api/weather + useWeather + WeatherPanel (current temp + condition + hi/lo + ~12h strip, WMO→Lucide, error/Retry) + grid dispatch (WX-01, WX-02)

**Wave 2** *(blocked on Wave 1 — shares app.ts/api.ts/DashboardGrid)*

- [x] 05-02-PLAN.md — Quick Links slice: relax url Zod validator (D-10) + GET /api/config (public fields only) + useConfig + QuickLinksPanel (icon-only tiles, scheme dispatch, favicon/monogram, empty-state hint, D-12 seed) + grid dispatch (QL-01)

**Wave 3** *(blocked on Waves 1-2)*

- [x] 05-03-PLAN.md — Polish + UAT: cohesion audit/token pass on both new panels (D-14) + Playwright MCP UAT verifying all 7 panels and SC1/SC2/SC3 with blocking human sign-off (WX-01, WX-02, QL-01)

**UI hint**: yes

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Foundation & Design System | 3/3 | Complete   | 2026-06-13 |
| 2. Uptime Panel | 5/5 | Complete   | 2026-06-16 |
| 3. Filesystem Panels | 5/5 | Complete   | 2026-06-17 |
| 4. Google OAuth + Email + Calendar | 6/6 | Complete   | 2026-06-17 |
| 5. Weather, Quick Links + Polish | 3/3 | Complete   | 2026-06-19 |
