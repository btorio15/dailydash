# Milestones

## v1.0 MVP (Shipped: 2026-06-19)

**Phases completed:** 5 phases, 22 plans, 30 tasks
**Timeline:** 2026-06-12 → 2026-06-18 (7 days)
**Scale:** 225 files changed, ~16,000 LOC TypeScript/TSX (client + server), 215 commits
**Requirements:** 30/30 v1 requirements shipped

**Delivered:** A polished, local-only morning dashboard that unifies site uptime, agent status, email, project notes, weather, calendar, and quick links into one at-a-glance screen — with the core value (never miss a site going down) delivered as live status plus a "since you last opened it" digest.

**Key accomplishments:**

- **Phase 1 — Foundation & Design System:** Hono BFF + Vite/React scaffold with Zod config/secrets loaders (secrets off-disk in `~/.config/dailydash/`), atomic `lastOpenedAt` state persistence, a provider contract pattern, and a full design system — CSS-variable tokens, typography/spacing scale, OS-driven light/dark theming, shadcn/ui + Tailwind v4 primitives, Framer Motion stagger, and a responsive bento grid shell.
- **Phase 2 — Uptime Panel (core value):** End-to-end uptime loop — UptimeProvider (batched UptimeRobot call, 60s cache, down-first sort, since-last-opened digest with ongoing-outage edge case), `/api/uptime` route, TanStack Query polling hook, and a six-state panel with manual refresh and relative timestamps.
- **Phase 3 — Filesystem Panels:** Agents panel (reads `~/.claude/jobs/` with Zod validation, graceful per-item degrade, pinned/elapsed ordering) and Project Notes panel (parses `.planning/STATE.md` + first unchecked `TODO.md` items), both filesystem-only with no OAuth risk, verified via Playwright MCP UAT.
- **Phase 4 — Google OAuth + Email + Calendar (highest-risk):** One-time localhost OAuth with refresh-token persistence (refresh→Keychain, access→SQLite via Drizzle/better-sqlite3, auto-refresh); Email panel with windowed unread list, true unread count, and optimistic triage (archive / mark-read / apply-label); Calendar panel showing today's chronological events.
- **Phase 5 — Weather, Quick Links + Polish:** Weather panel (IP-auto-located via ip-api → open-meteo, current temp + condition + today hi/lo + hourly strip, 10-min cache) and icon-tile Quick Links from local config — completing the full 7-panel cohesive layout with a cross-cutting token/polish pass and final UAT.

**Known deferred items at close:** 9 (acknowledged, see STATE.md Deferred Items)
- 3 phase VERIFICATION.md files (03, 04, 05) at `human_needed` — live browser verification was performed, formal sign-off not recorded.
- 5 quick-task directories (email/calendar reworks) with `missing` status tracking — code shipped and verified, status files not finalized.

---
