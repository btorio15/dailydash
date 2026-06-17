# Phase 3: Filesystem Panels - Context

**Gathered:** 2026-06-16
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 3 delivers two **read-only, local-filesystem panels**, proving the provider pattern with no external API and no OAuth:

- **Agents panel** — surfaces local Claude Code jobs from `~/.claude/jobs/`, each with state (running / blocked / done / stopped / failed), name, and last-updated time. Pinned jobs (from `~/.claude/jobs/pins.json`) appear first; running jobs show elapsed time. Malformed/partial `state.json` degrades gracefully (AG-01, AG-02, AG-03).
- **Project Notes panel** — per configured project directory, shows project name, current GSD status/phase, and last-activity date (from `.planning/STATE.md`), plus the first few unchecked TODO items (from `TODO.md`) (NT-01, NT-02).

Each panel follows the established **provider → `/api/*` route → TanStack Query poll** pattern from Phase 2. The browser never reads the filesystem directly — all reads happen server-side in Hono.

**Clarifies HOW to implement the above. Filesystem-only is a hard boundary: the `agentEndpoints` HTTP-polling config field is NOT used in this phase. Remote/multi-device access is a deferred future idea (see Deferred).**

</domain>

<decisions>
## Implementation Decisions

### Agents Panel — Scope & Ordering
- **D-01:** Default view is **active + recent**: running and blocked jobs are always shown; terminal jobs (done / stopped / failed) are shown only if updated recently. Older terminal jobs are hidden so the panel stays a live "what's working now" view. **Recency window defaults to ~24h** (Claude's discretion to tune; consider a small "N older finished" count if useful, but not required).
- **D-02:** Ordering is **by state, then recency**: group running → blocked → done/stopped/failed; within each group, most-recently-updated first (uses `updatedAt`). This mirrors the uptime panel's "problems first" bias (Phase 2 D-06). Pinned jobs (AG-02) always appear first, above this ordering.
- **D-03:** Each job row shows **name + colored state badge + relative last-updated**, and running jobs additionally show **elapsed time**. Plus a **one-line truncated `intent`/`detail` snippet** under the name for context. Keep it scannable — single snippet line, not multi-line.

### Agents Panel — Robustness (locked by AG-03 / roadmap SC#2)
- **D-04:** Each job's `state.json` is read with **schema validation** (Zod, mirroring the Phase 1/2 config-loader + provider pattern). A malformed/partial file renders that single job with an **"unreadable" indicator** and never crashes the panel — the other jobs still render.

### Project Notes Panel — Layout & Content
- **D-05:** **One block per project** — each configured project renders as a compact block: project name, a status line, and its top unchecked TODOs beneath. Everything visible at a glance (no expand/collapse interaction).
- **D-06:** Status line shows **phase + status + last activity** — e.g. "Phase 3 · executing · 2d ago" — parsed from `.planning/STATE.md`.
- **D-07:** Show the **first 3 unchecked TODO items** per project. "Unchecked" = markdown task-list items `- [ ]` (not `- [x]`).

### Project Notes — Source Conventions
- **D-08:** **TODO.md lookup order:** `<projectDir>/TODO.md` first, then `<projectDir>/.planning/TODO.md` as fallback. (Note: GSD's own captured todos live under `.planning/todos/`; this phase reads a single `TODO.md`, not that directory — researcher to confirm whether any target project keeps a `TODO.md` and flag if the fallback should also scan `.planning/todos/pending/`.)
- **D-09:** **Projects are configured via `config.json` `projectDirs`** (already in `AppConfigSchema`) — user lists absolute project paths. No auto-discovery in this phase.
- **D-10:** **Missing files degrade gracefully** — a configured project missing `.planning/STATE.md` or `TODO.md` still renders its block, with inline "no status" / "no TODOs" notes (mirrors the AG-03 degrade-don't-crash rule). Do not skip or silently omit.

### Refresh & Backend Shape (both panels)
- **D-11:** Both panels **auto-poll every 60s** via TanStack Query `refetchInterval`, matching the uptime panel's heartbeat (Phase 2 D-09). Manual refresh button per panel (UX-03 pattern) still applies.
- **D-12:** **No backend cache** — filesystem reads are cheap and have no rate limit, so each request reads fresh from disk. (The Phase 2 60s cache existed only for UptimeRobot rate-limit safety; not needed here.) The `PanelProvider` contract still applies; `getOrFetch` may pass a 0/short max-age or read-through.
- **D-13:** **Separate endpoints**: `GET /api/agents` and `GET /api/notes`, each backed by its own provider (`AgentsProvider`, `NotesProvider`) and client hook (`useAgents`, `useNotes`). Independent loading/error/refresh per panel — one provider per source, per Phase 2 pattern.

### Verification & UAT — Playwright MCP (locked method)
- **D-14:** Phase 3 acceptance/UAT is performed via **Playwright MCP browser automation against the running dev dashboard** (`http://localhost:5173`), Claude-driven — NOT manual user runthroughs. Because Phase 3 is fully filesystem-local (no external account/OAuth), every success criterion is exercisable by Claude with fixtures; the human role is final approval only. The plan MUST include a dedicated UAT/verification task (or per-plan verification steps) that uses the MCP browser tools.
- **D-15:** **UAT mechanics:** navigate to the dashboard, assert panel content via the **accessibility snapshot** (`browser_snapshot`) — not pixel diffing — and capture a **screenshot per panel state** (`browser_take_screenshot`) into `.playwright-mcp/` as evidence. Drive the manual refresh button via `browser_click`. Map each criterion to an explicit MCP assertion:
  - SC1 (AG-01/AG-02): Agents panel lists jobs with state badge + name + last-updated; pinned-first; running shows elapsed.
  - SC2 (AG-03): the "unreadable" degradation path renders and the panel survives.
  - SC3 (NT-01): each configured project shows name + phase/status + last activity.
  - SC4 (NT-02): first 3 unchecked TODOs render per project.
- **D-16:** **Test fixtures (set up before UAT, torn down after — never leave junk in real dirs):**
  - For SC2: create a temporary malformed/partial job under `~/.claude/jobs/<temp-id>/state.json` and assert the "unreadable" indicator, then remove it. Do NOT mutate the user's real jobs.
  - For SC3/SC4: point `config.json` `projectDirs` at one or two known fixture projects (this very repo qualifies — it has `.planning/STATE.md`; add/seed a `TODO.md` with both checked and unchecked items). Prefer a throwaway fixture dir over depending on live projects so assertions are deterministic; restore `config.json` afterward.
- **D-17:** Automated **e2e via `@playwright/test` is NOT added** in Phase 3 — Vitest remains the unit/component backbone (server: node, client: jsdom), and Playwright MCP covers interactive UAT. A formal e2e suite in CI is deferred (candidate for Phase 5 polish).

### Claude's Discretion
- Exact mapping of `state.json` `state`/related fields to the display model (running / blocked / done / stopped / failed) — researcher to enumerate the actual `state` values present and their semantics.
- Computing "elapsed" for running jobs and "last-updated" relative times from `createdAt`/`updatedAt` (reuse `client/src/lib/format.ts` `formatLastUpdated` / `formatDuration`).
- Exact `state.json` Zod schema shape (only the fields the panel needs must be validated; tolerate unknown extra keys).
- The exact recency threshold for hiding old terminal jobs (D-01, ~24h default).
- Parsing approach for `.planning/STATE.md` (phase/status/last-activity) — tolerant of format drift.
- Grid placement/sizing of the two panels (the `agents` and `notes`/`project-notes` registry slots already exist as placeholders from Phase 1).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope & requirements
- `.planning/ROADMAP.md` § "Phase 3: Filesystem Panels" — goal + 4 success criteria.
- `.planning/REQUIREMENTS.md` — AG-01, AG-02, AG-03, NT-01, NT-02.

### Phase 1/2 foundation this phase builds on (patterns to follow)
- `server/providers/types.ts` — `PanelProvider<TData>` (`fetch`/`getOrFetch(maxAgeMs)`/`lastFetchedAt`) and `PanelResponse<TData>` (`{data, lastFetchedAt, error}`). `AgentsProvider` and `NotesProvider` MUST implement these.
- `server/providers/uptime.ts` — reference implementation of a concrete provider (status mapping, sorting, sentinel for missing config, no key/api leakage) — mirror its structure for the filesystem providers.
- `server/config/loader.ts` + `server/config/schemas.ts` — `AppConfigSchema.projectDirs` (already defined) loaded server-side via `loadConfig()`/`CONFIG_PATH`; the `readJsonFile` try/catch (WR-05 fix) is the model for tolerant file reads. `agentEndpoints` exists here but is OUT of scope for Phase 3.
- `server/routes/uptime.ts` + `server/app.ts` — the route + `app.route('/api', ...)` registration pattern to mirror for `/api/agents` and `/api/notes`.
- `client/src/lib/api.ts` — TanStack Query client pattern (`fetch('/api/...')` + `useQuery` with `refetchInterval: 60_000`); add `useAgents` and `useNotes` hooks alongside `useUptime`.
- `client/src/lib/format.ts` — `formatLastUpdated`, `formatDuration` for relative times + elapsed; reuse, do not reimplement.
- `client/src/components/panels/PanelShell.tsx` — panel anatomy (header + content + caption + status dot), now with the live-tick caption fix; render agent rows / project blocks into it. States passed as props (no conditional unmount).
- `client/src/components/panels/PanelSkeletons.tsx` — existing shimmer skeletons for loading states; adapt for agent rows / project blocks.
- `client/src/components/layout/DashboardGrid.tsx` — registry slots for the agents and project-notes panels (placeholders from Phase 1) to fill with `<AgentsPanel />` / `<ProjectNotesPanel />`.
- `.planning/phases/01-foundation-design-system/01-UI-SPEC.md` — LOCKED design contract: status color tokens, panel shell anatomy, loading/error/empty state patterns + copy, "Updated Nm ago" caption, motion language.
- `.planning/phases/02-uptime-panel/02-CONTEXT.md` — Phase 2 decisions (provider pattern, states-as-props, 60s poll) carried forward.

### Data sources (for research)
- `~/.claude/jobs/<id>/state.json` — per-job state. Observed keys: `state`, `detail`, `tempo`, `inFlight`, `output`, `children`, `intent`, `sessionId`, `cwd`, `createdAt`, `updatedAt`, `firstTerminalAt`, `backend`, `name`, `nameSource` (and more). Researcher: enumerate the real `state` values and map to running/blocked/done/stopped/failed; confirm `firstTerminalAt` vs `updatedAt` for "last updated" and elapsed.
- `~/.claude/jobs/pins.json` — pinned job IDs (AG-02). Researcher: confirm exact shape (array of ids vs object).
- `~/.claude/jobs/<id>/timeline.jsonl` — per-job event timeline (likely NOT needed for v1; note as available).
- `<projectDir>/.planning/STATE.md` — project status/phase/last-activity source (NT-01). Same STATE.md format this very project uses — reference `.planning/STATE.md` for the shape.
- `<projectDir>/TODO.md` (fallback `<projectDir>/.planning/TODO.md`) — unchecked TODO source (NT-02).

### Stack
- `CLAUDE.md` § Recommended Stack — Hono routes, Zod validation, TanStack Query (`refetchInterval`), Lucide icons. **No external API, no node-cron, no SQLite/Drizzle** in this phase (pure filesystem reads).

### Verification tooling (UAT)
- **Playwright MCP browser tools** are connected and are the locked UAT method (D-14–D-16): `browser_navigate`, `browser_snapshot` (accessibility tree — primary assertion mechanism), `browser_take_screenshot`, `browser_click`, `browser_evaluate`, console capture. Evidence is written to `.playwright-mcp/`. The dev dashboard runs at `http://localhost:5173` (Vite) → `/api/*` proxied to Hono `:4000` (`npm run dev`). `@playwright/test` is intentionally NOT a project dependency (D-17).

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `PanelProvider<TData>` / `PanelResponse<TData>` (`server/providers/types.ts`) — the contract both new providers implement.
- `server/config/loader.ts` + `AppConfigSchema.projectDirs` — load configured project paths server-side; the WR-05 try/catch `readJsonFile` is the tolerant-read model for parsing job/state files.
- `client/src/lib/format.ts` (`formatLastUpdated`, `formatDuration`) — relative times + elapsed for job rows and project status lines.
- `PanelShell.tsx`, `PanelSkeletons.tsx`, status color tokens, `DashboardGrid` registry slots (`agents`, project-notes) — slots already render as placeholders; Phase 3 fills them.
- `client/src/lib/api.ts` TanStack Query pattern + `QueryProvider` — add `useAgents` / `useNotes` next to `useUptime`/`useDashboardLoad`.

### Established Patterns
- BFF boundary: browser → `/api/*` (Vite proxy → Hono :4000) → filesystem. Never read `~/.claude` or project dirs from the browser.
- Provider pattern: one provider class per data source implementing `PanelProvider`, exposed via one Hono route returning `PanelResponse`.
- Per-item schema validation with graceful degradation (Phase 2 no-key sentinel / WR-05 try-catch) — apply per-job and per-project so one bad file never breaks the panel.
- States-as-props (not conditional unmount) so panels don't re-trigger entrance animation on refetch (Phase 1 Pitfall 4 / D-09).
- Vitest infra exists (server: node env; client: jsdom) — add provider/route unit tests + panel component tests, including malformed-file degradation cases.

### Integration Points
- New `/api/agents` and `/api/notes` Hono routes registered in `server/app.ts`.
- New `AgentsProvider` and `NotesProvider` in `server/providers/`.
- New `AgentsPanel` and `ProjectNotesPanel` components consuming `useAgents` / `useNotes`, rendered into existing registry slots.

</code_context>

<specifics>
## Specific Ideas

- The Agents panel is a live "what's working now" view — bias toward surfacing active work (running/blocked first, old finished jobs hidden after ~24h), echoing the uptime panel's problems-first philosophy.
- Project Notes is a morning "where are my projects + what's next" briefing — one compact block per project with status + the next 3 TODOs.
- Keep Phase 3 lean and local: no external calls, no cache, no database — fresh filesystem reads on a 60s heartbeat.
- Robustness is a first-class feature here (AG-03): hand-edited/partial files are expected, so degrade-don't-crash applies to both panels.

</specifics>

<deferred>
## Deferred Ideas

- **Remote / multi-device access** (run Claude Code + backend on a Mac mini, view the dashboard from laptop/phone) — the server-side BFF architecture already permits this; Phase 3's decisions (server reads host paths, no browser filesystem access) keep the door open. A future phase would add: serve the built client from Hono + bind to LAN; make CORS configurable or serve same-origin (code-review WR-06 already flagged this); add auth + a secure tunnel (Tailscale / Cloudflare Tunnel) — important once Phase 4 adds email/calendar; tighten mobile-responsive layout (Phase 5 polish); and consider per-device `lastOpenedAt` (currently a single shared `state.json`). NOT in Phase 3 scope.
- **HTTP agent endpoints** (`agentEndpoints` config) — polling remote/HTTP agents rather than local `~/.claude/jobs/`. Schema field exists but is out of scope for the filesystem-only Phase 3; revisit if/when remote agents are needed.
- **Per-job timeline view** (`timeline.jsonl`) — richer drill-down into a job's events; not needed for the v1 at-a-glance panel.
- **Auto-discovery of projects** from a parent folder — deferred in favor of explicit `projectDirs` (D-09).
- **Configurable TODO count / older-finished-jobs count** — sensible defaults locked (3 TODOs, ~24h job window); make configurable only if it becomes a felt need.

### Reviewed Todos (not folded)
None — no pending todos matched this phase.

</deferred>

---

*Phase: 3-Filesystem Panels*
*Context gathered: 2026-06-16*
