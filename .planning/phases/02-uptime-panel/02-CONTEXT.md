# Phase 2: Uptime Panel - Context

**Gathered:** 2026-06-13
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 2 delivers the **Uptime panel** — the project's core value — fully working end-to-end, proving the complete browser → Hono → external API → cache → panel loop:

- **Live monitor status** — every UptimeRobot monitor's current up/down/paused state + name, visible without a page refresh (UP-01).
- **"Since you last opened" down-event digest** — a list of down/recovery events (with durations) that occurred since `lastOpenedAt`; clean state reads "No outages since you last opened dailydash" (UP-02).
- **Backend cache + rate-limit safety** — a single batched UptimeRobot API call cached for 60s server-side, so frontend polls never exceed the rate limit (UP-03 / SC#5).
- **Standard panel UX** — independent loading / error (with retry) / empty states, a "last updated" relative timestamp, and a manual refresh control (UX-01, UX-02, UX-03).

This phase implements the **first concrete `PanelProvider`** against the Phase 1 contract, establishing the pattern every later data panel (Email, Weather, Calendar, Agents, Notes) follows.

**Clarifies HOW to implement the above. New capabilities (response-time sparklines, 7-day % badge, historical analytics) are explicitly deferred — see Deferred Ideas.**

</domain>

<decisions>
## Implementation Decisions

### Down-Event Digest — Source & Storage
- **D-01:** The digest is computed from **UptimeRobot's own event logs** (`getMonitors` with `logs=1`), filtered to events occurring after `lastOpenedAt`. **No local event database.**
- **D-02:** **SQLite / Drizzle is NOT introduced in Phase 2** — this reverses the Phase 1 expectation (01-CONTEXT D-12, which assumed Phase 2 would need local history). Rationale (the deciding insight): the digest must include outages that happened **while dailydash was closed (e.g. overnight)**. A local node-cron poller only records events while the backend process is running, so it would miss exactly those overnight events. UptimeRobot monitors 24/7 and its log API is the only source that actually has them — so the API is the authoritative source and a local store adds no value for this feature. SQLite remains deferred until a feature genuinely needs durable local history beyond UptimeRobot's retention window.

### Digest Composition
- **D-03:** **One line per outage**, pairing each down event with its recovery into a single entry with the outage duration front-and-center — e.g. "marketing-site — down 22 min, recovered 7:34a". (Not a raw per-transition event list.)
- **D-04:** **Ongoing outages are included and flagged "still down"** with elapsed time, whether the outage began before or during the since-last-open window. Never miss a site that is down right now. (The live monitor list also shows it red — the digest additionally surfaces it as a change/alert with elapsed duration.)
- **D-05:** Digest entries are ordered **most-recent-first**. Clean-state message is exactly "No outages since you last opened dailydash" (locked by roadmap SC#2).

### Live Monitor List
- **D-06:** Monitors are ordered **down-first by status priority**: down → paused → up. Within each status group, preserve UptimeRobot's configured order. Problems surface at a glance — the point of the core-value panel.
- **D-07:** **Paused monitors are shown but visually de-emphasized** — reduced opacity + the amber "Paused" status badge — so they don't compete with live up/down signal. (Not hidden, not bottom-grouped.)
- **D-08:** Status colors are the locked Phase 1 tokens — `--status-up` (green), `--status-down` (red), `--status-paused` (amber), `--status-unknown` — used for the per-monitor status dot/badge. No new colors.

### Refresh Cadence
- **D-09:** The panel **auto-polls every 60s** via TanStack Query `refetchInterval`, aligned with the 60s backend cache. Cached responses absorb the polls so the UptimeRobot rate limit is never touched; the "last updated" stamp stays current. Manual refresh button (UX-03) forces a fresh fetch. Polling on window-focus auto-refresh (UX-06) is a deferred v1.x item — not in this phase.

### Panel State Edge Cases (Claude's Discretion, confirmed direction)
- **D-10:** When **no `uptimeRobotApiKey` is configured** in `secrets.json`, the panel shows the **empty/config state** (per UI-SPEC empty-state pattern) pointing the user to add the key to `~/.config/dailydash/secrets.json` — NOT an error state. A genuine API failure (bad key, network, 5xx) shows the **error state with the "Retry Connection" button** (locked UI-SPEC copy). No monitors configured (valid key, zero monitors) shows the empty state.
- **D-11:** "Last updated" uses the locked relative format ("Updated 2m ago", "just now" if < 60s) from the UI-SPEC copywriting contract.

### Claude's Discretion
- Exact `/api/uptime` route shape and the `UptimeProvider` class implementation (must conform to the Phase 1 `PanelProvider<TData>` + `PanelResponse<TData>` contracts).
- How the 60s server cache is implemented (in-memory via the provider's `getOrFetch(maxAgeMs)` is the established contract; no external cache).
- Mapping UptimeRobot's numeric status/log-type codes to the up/down/paused model and computing outage durations from log timestamps.
- The exact uptime panel skeleton already exists from Phase 1 (4 shimmer rows) — adapt as needed for the real monitor rows + digest section.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope & requirements
- `.planning/ROADMAP.md` § "Phase 2: Uptime Panel" — goal + 5 success criteria (note SC#5 locks the single-batched-call + 60s cache).
- `.planning/REQUIREMENTS.md` — UP-01, UP-02, UP-03, UX-01, UX-02, UX-03.

### Phase 1 foundation this phase builds on (read for the patterns to follow)
- `server/providers/types.ts` — `PanelProvider<TData>` (`fetch`/`getOrFetch(maxAgeMs)`/`lastFetchedAt`) and `PanelResponse<TData>` (`{data, lastFetchedAt, error}`). The UptimeProvider MUST implement these.
- `server/config/schemas.ts` — `SecretsConfigSchema.uptimeRobotApiKey` already defined; loaded server-side via `server/config/loader.ts` (`CONFIG_PATH`). Key never reaches the browser.
- `server/routes/load.ts` + `server/app.ts` — the existing route + `app.route('/api', ...)` registration pattern to mirror for `/api/uptime`.
- `client/src/lib/api.ts` — the TanStack Query client pattern (`fetch('/api/...')` + `useQuery`); add a `useUptime` hook with `refetchInterval: 60_000`.
- `client/src/components/panels/PanelShell.tsx` — panel anatomy (header + content + caption + status dot); render real monitor rows + digest into it.
- `client/src/components/panels/PanelSkeletons.tsx` — the existing Uptime shimmer skeleton (4 rows) for the loading state.
- `.planning/phases/01-foundation-design-system/01-UI-SPEC.md` — LOCKED design contract: status color tokens, panel shell anatomy, loading/error/empty state patterns + copy ("Could not load…", "Retry Connection", "Nothing here yet"), "Updated Nm ago" caption, motion language.
- `.planning/phases/01-foundation-design-system/01-CONTEXT.md` — Phase 1 locked decisions; note D-12 (SQLite deferral) is updated by this phase's D-02 (deferred further).

### Stack
- `CLAUDE.md` § Recommended Stack — TanStack Query (`refetchInterval`), Hono routes, Zod validation, Lucide icons. **node-cron is NOT needed in Phase 2** (no background poller — digest is request-time from the API). **better-sqlite3 / Drizzle are NOT introduced** (D-02).

### External API (for research)
- UptimeRobot API v2 — `getMonitors` endpoint with `logs=1` for per-monitor event logs (down/up/paused transitions with datetime + duration). Researcher to confirm: log-type codes, response shape, rate limits, and the single-batched-call form. (No committed doc yet — flag for `gsd-phase-researcher`.)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `PanelProvider<TData>` / `PanelResponse<TData>` (`server/providers/types.ts`) — the contract the `UptimeProvider` implements; `getOrFetch(maxAgeMs)` IS the 60s cache primitive (call with `60_000`).
- `server/config/loader.ts` + `SecretsConfigSchema` — load `uptimeRobotApiKey` server-side; already wired and Zod-validated.
- `PanelShell.tsx`, `PanelSkeletons.tsx`, status color tokens, `DashboardGrid` registry slot for `uptime` — the panel slot already renders as a placeholder; Phase 2 fills it with live data.
- `client/src/lib/api.ts` TanStack Query pattern + `QueryProvider` — add the uptime hook alongside `useDashboardLoad`.

### Established Patterns
- BFF boundary: browser → `/api/*` (Vite proxy → Hono :4000) → external API. Never call UptimeRobot from the browser.
- Provider pattern: one provider class per data source implementing `PanelProvider`, exposed via one Hono route returning `PanelResponse`.
- States passed as props (not conditional unmount) so the panel never re-triggers its entrance animation on refetch (Phase 1 Pitfall 4 / D-09).
- Vitest test infra exists (server: node env; client: jsdom) — add uptime provider/route unit tests + panel component tests.

### Integration Points
- New `/api/uptime` Hono route registered in `server/app.ts`.
- New `UptimeProvider` in `server/providers/`.
- Uptime panel component consumes a new `useUptime` hook and renders into the existing `uptime` registry slot.

</code_context>

<specifics>
## Specific Ideas

- "Never miss a site going down" is the product's core value — this panel is the one that must always work. Design choices bias toward surfacing problems: down-first ordering (D-06), ongoing outages flagged "still down" in the digest (D-04).
- The digest is a "what happened while I was away" briefing — a morning catch-up, distinct from the live status list. Most-recent-first, durations prominent.
- Keep Phase 2 lean: no database, no background poller — request-time computation from UptimeRobot's authoritative 24/7 logs.

</specifics>

<deferred>
## Deferred Ideas

- **SQLite + Drizzle local event store** — deferred again (was tentatively Phase 2 per 01-CONTEXT D-12). Revisit only when a feature needs durable local history beyond UptimeRobot's log retention (e.g. long-range analytics) — which is itself out of scope for v1.
- **Per-monitor response-time sparkline + 7-day uptime % badge** (UP-04, v1.x) — not in Phase 2.
- **Auto-refresh on tab/window focus** (UX-06, v1.x) — Phase 2 uses interval polling only.
- **Historical uptime analytics / long-range charts** — out of scope (UptimeRobot's job; link out).
- No scope-creep ideas surfaced beyond the above — discussion stayed within the uptime-panel boundary.

</deferred>

---

*Phase: 2-Uptime Panel*
*Context gathered: 2026-06-13*
