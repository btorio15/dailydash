# dailydash

## What This Is

dailydash is a personal, local-only web-app dashboard that you open each morning to start your day. It pulls together the things you'd otherwise check across many tabs — site uptime, agent status, new email, project pickup notes, weather, today's calendar, and quick links — into one polished at-a-glance screen. It is built for a single user (you), runs on your own machine, and reads from your own accounts and APIs.

## Core Value

You never miss a site going down — uptime is the one panel that must always work, surfaced both as live status and a "what happened since you last opened it" digest.

## Requirements

### Validated

<!-- Shipped and confirmed valuable. -->

(None yet — ship to validate)

### Active

<!-- Current scope. Building toward these. -->

- [ ] **Site uptime panel (core)** — read live status + uptime history from the UptimeRobot API; show current up/down state for every monitor and a "since you last opened dailydash" digest of any down events
- [ ] **Agent status panel** — unified view of two agent sources:
  - Local Claude Code jobs read directly from the jobs directory (`~/.claude/jobs/`), surfacing each job's state (running / done / failed / needs-input)
  - Deployed/hosted agents polled via each agent's HTTP status endpoint
- [ ] **Email panel** — connect Gmail (OAuth), pull new/unread mail, summarize with Claude, and triage from the dashboard (archive / mark-read / label)
- [ ] **Project notes panel** — scan configured project folders and surface "pickup notes / next steps" read from project files (e.g. `TODO.md`, GSD `.planning/STATE.md`)
- [ ] **Weather panel** — auto-detected location, today's forecast
- [ ] **Calendar panel** — today's events from Google Calendar
- [ ] **Quick links panel** — a configurable set of most-used links/tools
- [ ] **Polished, daily-use UI** — visually clean and pleasant to look at every day; one cohesive dashboard layout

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
- **Claude is available** for the email-summarization feature (and potentially other summarization).
- Greenfield — no existing code yet. Stack is open to recommendation, with a bias toward something a single developer can run locally and iterate on quickly.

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
| Uptime data comes from the UptimeRobot API rather than dailydash pinging sites itself | UptimeRobot already runs continuously and handles alerting; reusing it avoids rebuilding a monitor and keeps the dashboard a read-only glance | — Pending |
| Local web app, single user, runs on owner's machine | Keeps data private, avoids auth/hosting complexity, matches "personal morning glance" use | — Pending |
| Agent status combines two sources (local Claude Code jobs dir + deployed agent endpoints) into one panel | The two agent kinds report differently but the user wants a single unified view of "what's running" | — Pending |
| Local Claude Code job status is read from the jobs directory (`~/.claude/jobs/`) | Jobs already persist state there; reading the filesystem avoids any added reporting layer | — Pending |
| Gmail integration is read + triage (archive/mark-read/label), no sending | Morning triage is the value; composing mail is out of scope | — Pending |
| Project notes are read from files (`TODO.md`, `.planning/STATE.md`), not a task tool | Matches how the owner already records "where I left off"; no extra service to sync | — Pending |
| Weather location is auto-detected | Zero-config; adapts if the owner travels | — Pending |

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
*Last updated: 2026-06-16 — Phase 2 (Uptime Panel) complete: core value delivered end-to-end (live monitor status + since-last-opened digest).*
