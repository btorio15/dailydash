# Phase 2: Uptime Panel - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-13
**Phase:** 2-Uptime Panel
**Areas discussed:** Digest source & storage, Digest composition, Monitor list & ordering, Refresh cadence

---

## Digest Source & Storage

| Option | Description | Selected |
|--------|-------------|----------|
| UptimeRobot logs (no local DB) | Compute digest from getMonitors logs=1, filtered to since-lastOpenedAt; SQLite stays deferred | ✓ |
| Local SQLite event store | better-sqlite3 + Drizzle + node-cron poller writing transitions locally | |
| Hybrid | API logs as source of truth + SQLite cache for retention | |

**User's choice:** UptimeRobot logs, no local DB.
**Notes:** Deciding insight — the "since you last opened" digest must include outages that happened overnight while dailydash was closed. A local poller only records events while the backend runs, so it would miss them. UptimeRobot monitors 24/7 and is the only source with those events. This reverses Phase 1 D-12's assumption that SQLite would enter in Phase 2; SQLite is deferred further.

---

## Digest Composition

### Granularity
| Option | Description | Selected |
|--------|-------------|----------|
| One line per outage + duration | Pair down+recovery into a single entry, duration prominent | ✓ |
| Raw event list | Each transition as its own row | |
| Outage count summary + details | Lead with count, then per-outage lines | |

### Ongoing outage handling
| Option | Description | Selected |
|--------|-------------|----------|
| Include, flagged "still down" | Show ongoing outages with elapsed time + flag, regardless of when they started | ✓ |
| Only if started in window | Strict since-last-open events only | |
| Exclude ongoing | Recovered-only digest; current-down lives in live list | |

**User's choice:** One line per outage with duration; include ongoing outages flagged "still down".
**Notes:** Most-recent-first ordering (Claude discretion). Clean-state message locked by SC#2: "No outages since you last opened dailydash".

---

## Monitor List & Ordering

### Ordering
| Option | Description | Selected |
|--------|-------------|----------|
| Down-first (status priority) | down → paused → up; UptimeRobot order within group | ✓ |
| UptimeRobot's order | Mirror configured order | |
| Alphabetical | Stable A–Z | |

### Paused handling
| Option | Description | Selected |
|--------|-------------|----------|
| Shown, dimmed + amber badge | Visible but de-emphasized | ✓ |
| Grouped at bottom | Separate paused group at end | |
| Hidden entirely | Only active monitors shown | |

**User's choice:** Down-first ordering; paused shown dimmed with amber badge.

---

## Refresh Cadence

| Option | Description | Selected |
|--------|-------------|----------|
| Auto-poll every 60s | refetchInterval aligned with 60s backend cache | ✓ |
| On open + manual only | No background polling | |
| Auto-poll every 30s | More frequent UI refresh; API calls still ≤60s via cache | |

**User's choice:** Auto-poll every 60s, aligned with the 60s backend cache.
**Notes:** Window-focus auto-refresh (UX-06) deferred to v1.x.

---

## Claude's Discretion

- `/api/uptime` route + `UptimeProvider` implementation shape (conform to PanelProvider/PanelResponse contracts).
- 60s cache via the provider's `getOrFetch(60_000)` primitive (in-memory).
- UptimeRobot status/log-code → up/down/paused mapping + duration computation.
- No-key → empty/config state (point to secrets.json); API failure → error state with Retry Connection; relative "Updated Nm ago" timestamps.
- Digest ordered most-recent-first.

## Deferred Ideas

- SQLite + Drizzle local event store — deferred again (revisit only for durable history beyond UptimeRobot's window).
- Response-time sparkline + 7-day % badge (UP-04, v1.x).
- Auto-refresh on window focus (UX-06, v1.x).
- Historical analytics / long-range charts (out of scope).
