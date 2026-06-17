# Phase 3: Filesystem Panels - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-16
**Phase:** 3-Filesystem Panels
**Areas discussed:** Agents list scope & ordering, Project Notes layout & TODO depth, Conventions (TODO.md & project config), Refresh cadence

---

## Agents: scope (what to show)

| Option | Description | Selected |
|--------|-------------|----------|
| Active + recent | Running/blocked always; terminal jobs only if recently updated (~24h); older hidden | ✓ |
| All jobs, scrollable | Every job listed, most-recent first | |
| Pinned + running + count | Minimal: pinned + active + "N finished" summary | |

**User's choice:** Active + recent.

## Agents: ordering (non-pinned)

| Option | Description | Selected |
|--------|-------------|----------|
| Most-recently-updated first | Newest activity on top (updatedAt) | |
| By state, then recency | running → blocked → done/stopped/failed, newest within group | ✓ |
| Created order | Stable oldest-known order | |

**User's choice:** By state, then recency.

## Agents: row content

| Option | Description | Selected |
|--------|-------------|----------|
| Name + state + last-updated (+elapsed) | Clean at-a-glance row | ✓ (combined) |
| + one-line intent/detail | Truncated intent/detail snippet under name | ✓ (combined) |
| + children / cwd | Child count and/or cwd | |

**User's choice:** Both — name/state/last-update line AND a one-line intent/detail snippet.

---

## Project Notes: layout

| Option | Description | Selected |
|--------|-------------|----------|
| One block per project | Compact block: name + status/phase + last activity + top TODOs beneath | ✓ |
| List, expand for TODOs | Project list; TODOs on hover/expand | |
| Status group + TODO group | Statuses in one section, TODOs in another | |

**User's choice:** One block per project.

## Project Notes: TODO depth

| Option | Description | Selected |
|--------|-------------|----------|
| 3 | Top 3 unchecked items per project | ✓ |
| 5 | Top 5 | |
| Configurable (default 3) | config.json knob | |

**User's choice:** 3.

## Project Notes: status line content

| Option | Description | Selected |
|--------|-------------|----------|
| Phase + status + last activity | "Phase 3 · executing · 2d ago" | ✓ |
| Phase + last activity only | Leaner, drops status verb | |
| Phase/status + progress hint | Adds "2/5 plans" if parseable | |

**User's choice:** Phase + status + last activity.

---

## Conventions: TODO.md location

| Option | Description | Selected |
|--------|-------------|----------|
| Project root, fallback .planning/ | <projectDir>/TODO.md then <projectDir>/.planning/TODO.md | ✓ |
| Project root only | Just <projectDir>/TODO.md | |
| .planning/TODO.md only | GSD planning dir only | |

**User's choice:** Project root, fallback .planning/.

## Conventions: project configuration

| Option | Description | Selected |
|--------|-------------|----------|
| config.json projectDirs | Existing schema array of absolute paths | ✓ |
| projectDirs + auto-discover | Also scan a parent root for .planning/ children | |
| Auto-discover only | Scan a parent folder; no explicit list | |

**User's choice:** config.json projectDirs.

## Conventions: missing-file handling

| Option | Description | Selected |
|--------|-------------|----------|
| Show project, note what's missing | Render block; inline "no status"/"no TODOs" | ✓ |
| Show only what's present | Render existing parts, silently omit missing | |
| Skip non-GSD projects | Only projects with .planning/STATE.md | |

**User's choice:** Show project, note what's missing.

---

## Refresh: cadence

| Option | Description | Selected |
|--------|-------------|----------|
| 60s, matching uptime | Uniform dashboard heartbeat | ✓ |
| Faster (~20–30s) | More live for running jobs | |
| Manual refresh only | Read on load + manual button | |

**User's choice:** 60s, matching uptime.

## Refresh: backend caching

| Option | Description | Selected |
|--------|-------------|----------|
| Read fresh each request | No cache; always current | ✓ |
| Tiny cache (~5–10s) | Coalesce rapid/duplicate polls | |
| You decide | Claude's discretion | |

**User's choice:** Read fresh each request.

## Refresh: endpoint shape

| Option | Description | Selected |
|--------|-------------|----------|
| Separate /api/agents + /api/notes | Two independent providers/routes/hooks | ✓ |
| One combined endpoint | Single /api/filesystem returning both | |

**User's choice:** Separate /api/agents + /api/notes.

---

## Claude's Discretion

- `state.json` → display-state mapping (running/blocked/done/stopped/failed); enumerate real values in research.
- Exact recency threshold for hiding old terminal jobs (~24h default).
- Job/state/STATE.md Zod schema shapes (validate only needed fields, tolerate extras).
- Computing elapsed/last-updated from `createdAt`/`updatedAt` via existing `format.ts`.
- Grid placement/sizing of the two panels.

## Post-Discussion Addendum (2026-06-16)

- **UAT method = Playwright MCP** (CONTEXT D-14–D-17). User explicitly requested wiring Playwright MCP into the Phase 3 plan as the UAT method after a live MCP demonstration against the running dashboard. Because Phase 3 is fully filesystem-local, all four success criteria are Claude-drivable via MCP with fixtures (temp malformed job for AG-03; configured `projectDirs` fixture with STATE.md + TODO.md for NT-01/NT-02). `@playwright/test` intentionally not added; Vitest remains the unit/component backbone.

## Deferred Ideas

- **Remote / multi-device access** (Mac mini backend, view from laptop/phone) — raised by user during the "ready for context" check. Architecture (server-side BFF) already permits it; future phase would add LAN binding, configurable CORS (WR-06), auth + secure tunnel, mobile-responsive polish, per-device lastOpenedAt. Out of Phase 3 scope.
- **HTTP agent endpoints** (`agentEndpoints` config) — out of scope; Phase 3 is filesystem-only.
- **Per-job timeline view** (`timeline.jsonl`) — not needed for v1 glance.
- **Project auto-discovery** — deferred in favor of explicit projectDirs.
- **Configurable TODO count / older-job window** — defaults locked (3 / ~24h).
