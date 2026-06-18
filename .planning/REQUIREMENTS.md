# Requirements: dailydash

**Defined:** 2026-06-12
**Core Value:** You never miss a site going down — uptime must always work, as live status plus a "since you last opened it" digest.

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Foundation

- [x] **FND-01**: User can launch dailydash locally and open it in a browser as one cohesive dashboard
- [x] **FND-02**: All third-party API calls are proxied through a local backend so API keys and OAuth tokens never reach the browser
- [x] **FND-03**: API keys and OAuth tokens are stored locally and securely, and are excluded from version control
- [x] **FND-04**: User configures panels (UptimeRobot key, Google account, project directories, quick links, agent endpoints, calendar IDs) via a local config file read at startup
- [x] **FND-05**: dailydash records when it was last opened and persists this across restarts (enables the uptime digest)

### Authentication

- [x] **AUTH-01**: User completes a one-time Google OAuth flow on localhost granting Gmail (modify) and Calendar (read) access
- [x] **AUTH-02**: OAuth access tokens refresh automatically so the user stays connected without re-authenticating each session

### Site Uptime (core)

- [x] **UP-01**: User sees current status (up / down / paused) and name for every UptimeRobot monitor
- [x] **UP-02**: User sees a "what happened since you last opened dailydash" digest listing any down/recovery events with their duration in the interval
- [x] **UP-03**: Uptime data refreshes on open and via a manual refresh, served through a backend cache that respects UptimeRobot's rate limit

### Agent Status

- [x] **AG-01**: User sees each local Claude Code job from `~/.claude/jobs/` with its state (running / blocked / done / stopped / failed), name, and last-updated time
- [x] **AG-02**: Pinned jobs (from `pins.json`) are surfaced first, and running jobs show elapsed time
- [x] **AG-03**: Job state is read with schema validation so a changed or partial job file degrades gracefully instead of breaking the panel

### Email

- [x] **EM-01**: User sees a list of unread inbox emails with sender, subject, and snippet
- [x] **EM-02**: User sees the unread inbox count
- [x] **EM-03**: User can archive an email from the dashboard
- [x] **EM-04**: User can mark an email as read from the dashboard
- [x] **EM-05**: User can apply a Gmail label to an email from the dashboard

### Project Notes

- [x] **NT-01**: User sees, per configured project, the project name, current status/phase, and last activity date read from `.planning/STATE.md`
- [x] **NT-02**: User sees the first few unchecked TODO items from each project's `TODO.md`

### Weather

- [x] **WX-01**: User sees current temperature and conditions for their auto-detected location
- [x] **WX-02**: User sees today's high and low

### Calendar

- [x] **CL-01**: User sees today's Google Calendar events in time order with start time and title

### Quick Links

- [x] **QL-01**: User sees a grid of configurable quick links that open in a new tab

### Dashboard UX

- [x] **UX-01**: Each panel independently shows loading, empty, and error states without blocking other panels
- [x] **UX-02**: Each panel shows a "last updated" relative timestamp
- [x] **UX-03**: Each panel has a manual refresh control
- [x] **UX-04**: The dashboard supports dark mode (respects OS `prefers-color-scheme`)
- [x] **UX-05**: The dashboard presents all panels in one polished, cohesive layout
- [x] **UX-08**: A shared design system — color tokens, typography scale, spacing, component primitives, and motion language — is established up front and governs every panel, so the whole dashboard looks and feels like one polished product

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### Email

- **EM-06** (v1.x): Claude writes a one-line AI summary per unread email so the user can scan many messages as a few decisions
- **EM-07** (v2): AI priority classification (urgent / informational / newsletter)

### Agent Status

- **AG-04** (v1.x): Deployed agents' HTTP status endpoints are polled and shown alongside local jobs (`{status, last_seen}` convention)
- **AG-05** (v1.x): Each job shows a last-line preview from its `timeline.jsonl`

### Site Uptime

- **UP-04** (v1.x): Per-monitor response-time sparkline and 7-day uptime % badge

### Calendar

- **CL-02** (v1.x): Next-event countdown and one-click video-link (Zoom/Meet/Teams) extraction

### Weather

- **WX-03** (v2): Today's hourly precipitation chart

### Dashboard UX

- **UX-06** (v1.x): Auto-refresh stale panels when the tab regains focus
- **UX-07** (v2): User-configurable panel order/layout

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| Multi-user / accounts / login | Single-user local personal tool; no auth layer needed |
| Cloud hosting / remote access | Runs locally only; keeps setup simple and data private |
| dailydash self-monitoring (pinging sites itself) | UptimeRobot is the always-on monitor; rebuilding it adds false positives and maintenance |
| Push / desktop notifications | UptimeRobot already handles alerting; a second alert layer from a browser tab is redundant |
| Email composing / sending / reply | Triage + summary only; jump to Gmail to write. Avoids OAuth scope escalation and UI complexity |
| Full email body rendering in panel | HTML-email rendering is a security/layout hazard; panel shows snippet (+ summary later), links to Gmail |
| Real-time WebSocket uptime streaming | UptimeRobot checks every 5 min on free plan; sub-5-min updates are false freshness |
| Historical uptime analytics / long-range charts | That's UptimeRobot's job; dashboard is a morning glance, link out for deep analysis |
| Task-tool sync (Linear / GitHub Issues / Todoist) for notes | File-based notes cover v1; tool sync adds multiple integrations and sync state |
| Panel drag-to-reorder / fully custom layout (v1) | Hardcode a sensible layout for one user; revisit only if daily friction appears |

## Traceability

Which phases cover which requirements. Populated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| FND-01 | Phase 1 | Complete |
| FND-02 | Phase 1 | Complete |
| FND-03 | Phase 1 | Complete |
| FND-04 | Phase 1 | Complete |
| FND-05 | Phase 1 | Complete |
| UX-04 | Phase 1 | Complete |
| UX-05 | Phase 1 | Complete |
| UX-08 | Phase 1 | Complete |
| UP-01 | Phase 2 | Complete |
| UP-02 | Phase 2 | Complete |
| UP-03 | Phase 2 | Complete |
| UX-01 | Phase 2 | Complete |
| UX-02 | Phase 2 | Complete |
| UX-03 | Phase 2 | Complete |
| AG-01 | Phase 3 | Complete |
| AG-02 | Phase 3 | Complete |
| AG-03 | Phase 3 | Complete |
| NT-01 | Phase 3 | Complete |
| NT-02 | Phase 3 | Complete |
| AUTH-01 | Phase 4 | Complete |
| AUTH-02 | Phase 4 | Complete |
| EM-01 | Phase 4 | Complete |
| EM-02 | Phase 4 | Complete |
| EM-03 | Phase 4 | Complete |
| EM-04 | Phase 4 | Complete |
| EM-05 | Phase 4 | Complete |
| CL-01 | Phase 4 | Complete |
| WX-01 | Phase 5 | Complete |
| WX-02 | Phase 5 | Complete |
| QL-01 | Phase 5 | Complete |

**Coverage:**
- v1 requirements: 30 total
- Mapped to phases: 30 ✓
- Unmapped: 0 ✓

---
*Requirements defined: 2026-06-12*
*Last updated: 2026-06-12 — UX-08 added (design system requirement); traceability updated to 30/30*
