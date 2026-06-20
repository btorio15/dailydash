# dailydash

## What This Is

dailydash is a personal, local-only web-app dashboard that you open each morning to start your day. It pulls together the things you'd otherwise check across many tabs — site uptime, agent status, new email, project pickup notes, weather, today's calendar, and quick links — into one polished at-a-glance screen. It is built for a single user (you), runs on your own machine, and reads from your own accounts and APIs.

## Core Value

You never miss a site going down — uptime is the one panel that must always work, surfaced both as live status and a "what happened since you last opened it" digest.

## Current Milestone: v1.1 Travel Destination Panel

**Goal:** Surface the daily travel-destination note that an external scheduled agent writes into the owner's Obsidian vault each night as a minimal, polished 8th panel on the dashboard.

**Target features:**
- "Today's Destination" panel — hero image + city/country + the agent-written one-line hook
- Backend reads the vault filesystem directly (BFF, same pattern as the v1.0 notes/agents panels); resolves today's pick from `_meta/run-status.md`, parses the destination note's frontmatter + hook
- Serves the hero image (`Attachments/<slug>-1.jpg`) to the browser through the backend
- Configurable vault path; graceful empty/error states (no note yet / agent hasn't run / vault missing)

**Key context:** Vault `/Users/bentorio/Documents/ObsidianVault`, read-only. No LLM — the agent already writes a polished hook blockquote that serves as the summary. Reuses the established filesystem-panel pattern (`getOrFetch(0)`, static query key).

## Requirements

### Validated

<!-- Shipped and confirmed valuable. -->

- ✓ **Site uptime panel (core)** — v1.0 — live UptimeRobot status for every monitor + "since you last opened dailydash" down/recovery digest, 60s backend cache
- ✓ **Agent status panel (local jobs)** — v1.0 — reads `~/.claude/jobs/` with schema validation and graceful degrade; pinned-first, elapsed time *(deployed-endpoint polling deferred to v1.x — AG-04)*
- ✓ **Email panel** — v1.0 — Gmail OAuth, windowed unread list + true count, triage (archive / mark-read / apply-label) *(Claude AI summary deferred to v1.x — EM-06)*
- ✓ **Project notes panel** — v1.0 — per-project name/status/phase from `.planning/STATE.md` + first unchecked `TODO.md` items
- ✓ **Weather panel** — v1.0 — auto-detected location (ip-api → open-meteo), current temp + condition + today hi/lo + hourly strip
- ✓ **Calendar panel** — v1.0 — today's Google Calendar events in chronological order
- ✓ **Quick links panel** — v1.0 — configurable icon-tile grid driven by local config
- ✓ **Polished, daily-use UI** — v1.0 — shared design system (tokens, typography, motion) + one cohesive 7-panel bento layout

### Active

<!-- Current scope. Building toward these. Populated when next milestone is defined. -->

**v1.1 — Travel Destination Panel** (scoped; see REQUIREMENTS.md for REQ-IDs):
- Today's Destination panel reading the Obsidian travel vault (minimal card: hero image + city/country + hook)

Other v1.x backlog candidates (not in v1.1): AI email summary (EM-06), deployed-agent endpoint polling (AG-04), job timeline preview (AG-05), uptime sparkline/7-day % (UP-04), calendar countdown + video-link (CL-02), tab-focus auto-refresh (UX-06).

### Out of Scope

<!-- Explicit boundaries. Includes reasoning to prevent re-adding. -->

- Multi-user / team accounts — this is a single-user personal tool; no auth or shared data needed
- Cloud hosting / remote access — runs locally only; keeps setup simple and data private
- dailydash doing its own uptime monitoring or alerting — UptimeRobot remains the always-on monitor and alerter; dailydash only reads and displays its data
- Git / PR activity panel — considered but deferred; not part of v1
- Task-tool sync (GitHub Issues / Linear / Todoist) for project notes — notes come from files in v1; tool sync is a possible later addition
- Email composing / sending — read + triage only, no outbound mail

## Context

- **Single-user personal environment.** Owner: Benjamin Torio (paartorio@gmail.com). All data sources are the owner's own accounts.
- **Heavy Claude Code / GSD user.** Local "agents" are Claude Code background jobs that already write state under `~/.claude/jobs/<job-id>/`; the project-notes source is largely GSD `.planning/` directories and repo `TODO.md` files.
- **Existing tooling to integrate with (not rebuild):** UptimeRobot (uptime monitoring + alerting), Gmail, Google Calendar.
- **Claude is available** for the email-summarization feature (and potentially other summarization) — not yet wired (EM-06 deferred to v1.x).
- **v1.0 shipped (2026-06-19).** ~16,000 LOC TypeScript/TSX across a Hono BFF + Vite/React frontend. Stack: React 19, Vite, TypeScript, Hono, Tailwind v4 + shadcn/ui, TanStack Query, Framer Motion, better-sqlite3 + Drizzle, @napi-rs/keyring, googleapis. All 7 panels live; built and verified locally in-browser over a 7-day initial milestone.

## Constraints

- **Form factor**: Local web app opened in a browser — runs on the owner's machine, no third-party hosting of data.
- **UI quality**: Polished and pleasant — this is looked at every day, so visual quality matters more than for a throwaway tool.
- **Integrations**: Uptime data must come from the UptimeRobot API (not a self-built pinger). Email/Calendar via Google OAuth (Gmail read+modify, Calendar read).
- **Secrets**: API keys and OAuth tokens stay local to the owner's machine.
- **Tech stack**: Open to recommendation — no strong constraint beyond "local, single-developer-friendly, fast to iterate."

## Key Decisions

<!-- Decisions that constrain future work. Add throughout project lifecycle. -->

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Uptime data comes from the UptimeRobot API rather than dailydash pinging sites itself | UptimeRobot already runs continuously and handles alerting; reusing it avoids rebuilding a monitor and keeps the dashboard a read-only glance | ✓ Good — shipped v1.0; 60s backend cache keeps within rate limit |
| Local web app, single user, runs on owner's machine | Keeps data private, avoids auth/hosting complexity, matches "personal morning glance" use | ✓ Good — shipped v1.0 |
| BFF architecture (Hono backend + Vite/React frontend); no direct browser-to-external-API calls | Keeps API keys and OAuth tokens off the browser; one place for caching and secrets | ✓ Good — shipped v1.0; secrets confirmed off-disk in `~/.config/dailydash/` |
| Secrets stored in `~/.config/dailydash/` (outside repo); refresh token in macOS Keychain | Encrypted, access-controlled, never git-tracked | ✓ Good — shipped v1.0 (Keychain via @napi-rs/keyring, access token in SQLite) |
| Agent status combines two sources (local Claude Code jobs dir + deployed agent endpoints) into one panel | The two agent kinds report differently but the user wants a single unified view of "what's running" | ⚠️ Partial — local jobs shipped v1.0; deployed-endpoint polling deferred to v1.x (AG-04) |
| Local Claude Code job status is read from the jobs directory (`~/.claude/jobs/`) | Jobs already persist state there; reading the filesystem avoids any added reporting layer | ✓ Good — shipped v1.0 with Zod validation + graceful degrade |
| Gmail integration is read + triage (archive/mark-read/label), no sending | Morning triage is the value; composing mail is out of scope | ✓ Good — shipped v1.0 |
| Google OAuth consent screen published to "In production" before first token stored | "Testing" mode expires refresh tokens every 7 days | ✓ Good — followed in Phase 4; tokens persist |
| Project notes are read from files (`TODO.md`, `.planning/STATE.md`), not a task tool | Matches how the owner already records "where I left off"; no extra service to sync | ✓ Good — shipped v1.0 |
| Weather location is auto-detected | Zero-config; adapts if the owner travels | ✓ Good — shipped v1.0 (ip-api with config lat/lng override) |
| Design system (UX-08) elevated to a first-class Phase 1 deliverable | Establishing tokens/typography/motion up front makes every panel inherit one polished look | ✓ Good — shipped v1.0; all panels use CSS-variable tokens, no hard-coded values |
| Travel panel reads the Obsidian vault filesystem read-only via the BFF; no LLM summary (the upstream agent already writes a one-line hook) | Reuses the proven filesystem-panel pattern; the agent's hook is purpose-written, so re-summarizing adds cost without value | ⏳ v1.1 — scoped |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd:complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-06-20 — milestone v1.1 (Travel Destination Panel) scoped. v1.0 MVP: all 7 panels shipped; 30/30 v1 requirements validated.*
