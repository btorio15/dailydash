---
gsd_state_version: 1.0
milestone: v1.0
milestone_name: MVP
status: Awaiting next milestone
stopped_at: "Phase 5 context gathered (.planning/phases/05-weather-quick-links-polish/05-CONTEXT.md) — ready to plan. Decisions: weather = current+condition+today hi/lo + ~12h hourly strip, °F, IP auto (ip-api) w/ config lat/lng override, error+retry on fail (open-meteo, BFF); quick links = icon-only tiles (label on hover), favicon+monogram (config Lucide wins), supports app deep-links via URL scheme (relax url validation), seed 8 links (Gmail/YouTube/GitHub/Cloudflare web, then Spotify/Steam/Discord/Obsidian apps), helpful empty-state hint; polish = match design system. NEXT: /gsd-plan-phase 5. [Prior: Live in-browser OAuth verification DONE (already authenticated; replaced a stale :4000 backend with this branch's code, pinned_emails migration applied). Confirmed live: email shows windowed unread (7) with subjects/snippets WRAPPING (no right clip) + 2-line clamp, ~6 rows fit, scrollbar hidden, action overlay (Archive/Mark read/Pin/Label) reveals on hover; calendar shows the upcoming Jun 24 all-day event because today is empty (no empty box). Found 3 cosmetic issues (see Pending Todos: HTML entities in snippets, sender-name quotes, overlay covers text on hover). Triage/Pin click-throughs NOT exercised (avoid mutating the real inbox). Dev server left running (vite :5173, hono :4000). Milestone v1.0 at 4/5 phases; Phase 5 (Weather, Quick Links + Polish) not started."
last_updated: "2026-06-19T01:06:34.024Z"
last_activity: 2026-06-19 — Milestone v1.0 completed and archived
progress:
  total_phases: 5
  completed_phases: 5
  total_plans: 22
  completed_plans: 22
  percent: 100
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-06-19)

**Core value:** You never miss a site going down — uptime must always work, as live status plus a "since you last opened it" digest.
**Current focus:** Planning next milestone (v1.0 MVP shipped)

## Current Position

Phase: Milestone v1.0 complete
Plan: —
Status: Awaiting next milestone
Last activity: 2026-06-19 — Completed quick task 260618-rhp: todo-sync synthesizer switch (Claude Code / Max default)

## Performance Metrics

**Velocity:**

- Total plans completed: 8
- Average duration: —
- Total execution time: 0 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01 | 3 | - | - |
| 02 | 5 | - | - |

**Recent Trend:**

- Last 5 plans: —
- Trend: —

*Updated after each plan completion*
| Phase 01-foundation-design-system P01 | 5 | 3 tasks | 16 files |
| Phase 01-foundation-design-system P03 | 13 | 2 tasks | 12 files |
| Phase 02-uptime-panel P03 | 8 | 2 tasks | 3 files |
| Phase 02-uptime-panel P04 | 5 | 1 tasks | 1 files |
| Phase 02-uptime-panel P05 | 25 | 3 tasks | 8 files |
| Phase 03 P01 | 25 | 2 tasks | 2 files |
| Phase 03 P02 | 3 | 2 tasks | 2 files |
| Phase 03-filesystem-panels P03 | 6 | 3 tasks | 7 files |
| Phase 03-filesystem-panels P04 | 6 | 3 tasks | 7 files |
| Phase 04-google-oauth-email-calendar P03 | 12 | 2 tasks | 5 files |
| Phase 04-google-oauth-email-calendar P04 | 5 | 2 tasks | 7 files |
| Phase 04-google-oauth-email-calendar P05 | 10min | 2 tasks | 10 files |
| Phase 04-google-oauth-email-calendar P06 | 15 | 2 tasks | 7 files |
| Phase 05-weather-quick-links-polish P01 | 25 | 3 tasks | 9 files |

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- Roadmap: BFF architecture (Hono backend + Vite/React frontend) — no direct browser-to-external-API calls ever
- Roadmap: Phase 4 (Google OAuth) is flagged highest-risk — consent screen must be published to "In production" before first token is stored
- Roadmap: All secrets stored in `~/.config/dailydash/` outside the repo tree
- Roadmap revision: Design system (UX-08) elevated to first-class Phase 1 deliverable — color tokens, typography scale, spacing, shadcn/ui + Tailwind v4 primitives, motion language, and responsive grid must all be established before any feature panel is built
- [Phase ?]: CONFIG_PATH uses lazy getters so DAILYDASH_CONFIG_DIR test override is honored on each access
- [Phase ?]: vitest environmentMatchGlobs routes server tests to node env and client tests to jsdom env without per-file comments
- [Phase 01-02]: shadcn CLI requires tsconfig.json (not tsconfig.app.json) to have compilerOptions.paths for @/* alias resolution — paths must be duplicated in both files for split-config Vite monorepos
- [Phase 01-02]: shadcn init base-nova style places components in a literal @/ subdirectory (not resolving the TS path alias) — always use default style for Vite+React projects
- [Phase 01-02]: index.css must be restored wholesale after shadcn init — the CLI injects .dark class, extra @imports (tw-animate-css, Geist font), and overwrites token values
- [Phase ?]: Vitest monorepo React deduplication: client-side packages installed as root devDeps + resolve.dedupe prevents Invalid hook call from duplicate React instances
- [Phase ?]: PanelMotionWrapper is the direct CSS grid child — gridRow: span 2 via inline style on motion.div for Uptime/Email (not inner div)
- [Phase ?]: NotesProvider stateAvailable: true only when STATE.md exists AND parseStateMd returned at least one non-null field
- [Phase ?]: NotesProvider todosAvailable: true when any TODO file existed at either path regardless of todos array being empty
- [Phase ?]: agents route uses getOrFetch(0)
- [Phase ?]: useAgents queryKey is static ['agents'] — no lastOpenedAt dependency unlike useUptime
- [Phase ?]: JobRow name fallback: name → first 40 chars of intent → 8-char monospace id
- [Phase 03-04]: notes route uses getOrFetch(0) — D-12: no cache, filesystem reads are cheap
- [Phase 03-04]: useNotes queryKey is static ['notes'] — no dynamic param unlike useUptime
- [Phase 03-04]: buildStatusLine milestone_name sentinel guard — 'milestone' → omit prefix (server already filters, but UI guards for safety)
- [Phase 03-04]: statusDot='unknown' always for ProjectNotesPanel — notes have no health semantics per UI-SPEC
- [Phase ?]: opacity:0 for email action cluster keeps buttons tab-reachable (D-03 keyboard accessibility)
- [Phase ?]: Root devDep install of Radix popover/dialog/cmdk + vitest dedupe required for jsdom React singleton
- [Phase ?]: EmailPanel Connect paragraph uses 'Sign in with Google' not 'Connect Google' to avoid getByText duplicate match in tests
- [Phase ?]: calendarRoute at /api

### Pending Todos

All 3 cosmetic items found during browser verification were fixed in `abcdfa0` (verified live):

- ~~HTML entities not decoded in snippets~~ → decodeHtmlEntities() applied to subject + snippet (DONE)
- ~~Sender display names show surrounding quotes~~ → extractSenderName strips wrapping quotes (DONE)
- ~~Action overlay covers/blends with text~~ → toolbar now solid --popover bg + border + shadow (DONE; still overlays text on hover but reads as a distinct floating control — acceptable)

None outstanding.

### Blockers/Concerns

- **Phase 4 pre-condition:** Google OAuth consent screen must be published to "In production" in Google Cloud Console before Phase 4 begins. Staying in "Testing" mode causes refresh tokens to expire every 7 days — do not skip this step.
- **Phase 3 pre-condition:** Claude Code `state.json` schema is internal and undocumented. Zod validation with graceful degradation must be implemented from day one of Phase 3 (schema verified at cliVersion 2.1.175 on 2026-06-12).

### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|
| 260617-hsd | Fix email-panel triage (server cache busted on modify) + panel width blowout (grid min-width:0) | 2026-06-17 | 5be89d5 | [260617-hsd-fix-email-triage-and-panel-width](./quick/260617-hsd-fix-email-triage-and-panel-width/) |
| 260617-hzu | UI-REVIEW polish — badge→header + capped caption (1,4) and connect copy/CTA (2) committed; remaining items folded into the email/calendar reworks; capped-caption logic later removed by ie4 (SUPERSEDED) | 2026-06-17 | 9bf63df | [260617-hzu-ui-review-polish-email-calendar](./quick/260617-hzu-ui-review-polish-email-calendar/) |
| 260617-ie4 | Email rework — unread within max(24h, last-open) window, local-DB pinning (pinned_emails table) persisting until unpinned, wrap subject/snippet, exclude spam, windowed badge count | 2026-06-17 | b0f33f6 | [260617-ie4-rework-email-panel](./quick/260617-ie4-rework-email-panel/) |
| 260617-if3 | Calendar rework — today + soonest ~10 upcoming (≤14d) grouped by day (Today/Tomorrow/date), redefined empty state, row hover; built in parallel worktree + merged | 2026-06-17 | 6eb2f31 | [260617-if3-rework-calendar-panel](./quick/260617-if3-rework-calendar-panel/) |
| 260618-qws | todo-sync tool — headless CLI auto-maintains each project's `.planning/TODO.md` from planning docs via Claude `claude-haiku-4-5` synthesis (sha256 hash-gate skips unchanged projects); standalone launchd LaunchAgent (07:00/13:00 + WatchPaths); non-destructive (writes only `.planning/TODO.md`, never root `TODO.md`) | 2026-06-19 | f614ba3 | [260618-qws-build-dailydash-todo-sync-tool-auto-main](./quick/260618-qws-build-dailydash-todo-sync-tool-auto-main/) |
| 260618-rhp | todo-sync synthesizer switch — `todoSync.synthesizer` config (default `claude-code`, model `haiku`); default now uses Claude Code headless (`claude -p`, Max OAuth — no API billing, API key never read); `@anthropic-ai/sdk` path kept behind `synthesizer:"api"` opt-in; missing `claude` binary degrades to `skipped-no-claude` (no API fallback); installer sets `DAILYDASH_CLAUDE_BIN`, never `ANTHROPIC_API_KEY` | 2026-06-19 | 57479d1 | [260618-rhp-switch-todo-sync-default-synthesizer-to-](./quick/260618-rhp-switch-todo-sync-default-synthesizer-to-/) |
| fast | Notes panel — projects with no usable STATE.md ("No status" degrade) sort to the bottom automatically; stable sort preserves config order within each group (+2 ordering tests) | 2026-06-19 | 8a7b585 | — |
| fast | Email panel — fix subject/snippet right-edge clipping (Radix scroll-area viewport forced to block in index.css) + clamp subject/snippet to 2 lines so ~4 rows fit | 2026-06-17 | aa853bc | — |
| fast | Email panel — hide scroll-area scrollbar (global) + float action buttons as absolute overlay so rows reserve zero extra height (tighter, more emails fit) | 2026-06-17 | e065da8 | — |
| fast | Scope scrollbar-hide to EMAIL panel only via additive ScrollArea hideScrollbar prop (omits custom ScrollBar; Radix still hides native); removed dead global rule that matched nothing | 2026-06-17 | ba8b908 | — |
| fast | Fix scroll regression — Radix gates viewport overflow on a mounted Scrollbar, so hideScrollbar now keeps ScrollBar mounted but opacity:0 (restores trackpad/wheel scroll while staying visually hidden) | 2026-06-17 | 71a66c4 | — |

## Deferred Items

Items acknowledged and deferred at v1.0 milestone close on 2026-06-19:

| Category | Item | Status | Deferred At |
|----------|------|--------|-------------|
| verification | 03-VERIFICATION.md | human_needed | 2026-06-19 |
| verification | 04-VERIFICATION.md | human_needed | 2026-06-19 |
| verification | 05-VERIFICATION.md | human_needed | 2026-06-19 |
| quick_task | 260617-38l-notes-panel-surface-gsd-pending-todos | missing | 2026-06-19 |
| quick_task | 260617-hsd-fix-email-triage-and-panel-width | missing | 2026-06-19 |
| quick_task | 260617-hzu-ui-review-polish-email-calendar | missing | 2026-06-19 |
| quick_task | 260617-ie4-rework-email-panel | missing | 2026-06-19 |
| quick_task | 260617-if3-rework-calendar-panel | missing | 2026-06-19 |

Note: All deferred items are tracking/sign-off artifacts only — the underlying code shipped and was verified live in-browser. The 3 VERIFICATION.md files lack a recorded human sign-off; the 5 quick-task directories have unfinalized status files.

## Session Continuity

Last session: 2026-06-18T04:24:00.672Z
Stopped at: Phase 5 context gathered (.planning/phases/05-weather-quick-links-polish/05-CONTEXT.md) — ready to plan. Decisions: weather = current+condition+today hi/lo + ~12h hourly strip, °F, IP auto (ip-api) w/ config lat/lng override, error+retry on fail (open-meteo, BFF); quick links = icon-only tiles (label on hover), favicon+monogram (config Lucide wins), supports app deep-links via URL scheme (relax url validation), seed 8 links (Gmail/YouTube/GitHub/Cloudflare web, then Spotify/Steam/Discord/Obsidian apps), helpful empty-state hint; polish = match design system. NEXT: /gsd-plan-phase 5. [Prior: Live in-browser OAuth verification DONE (already authenticated; replaced a stale :4000 backend with this branch's code, pinned_emails migration applied). Confirmed live: email shows windowed unread (7) with subjects/snippets WRAPPING (no right clip) + 2-line clamp, ~6 rows fit, scrollbar hidden, action overlay (Archive/Mark read/Pin/Label) reveals on hover; calendar shows the upcoming Jun 24 all-day event because today is empty (no empty box). Found 3 cosmetic issues (see Pending Todos: HTML entities in snippets, sender-name quotes, overlay covers text on hover). Triage/Pin click-throughs NOT exercised (avoid mutating the real inbox). Dev server left running (vite :5173, hono :4000). Milestone v1.0 at 4/5 phases; Phase 5 (Weather, Quick Links + Polish) not started.
Resume file: None

## Operator Next Steps

- Start the next milestone with /gsd-new-milestone
