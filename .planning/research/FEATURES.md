# Feature Research

**Domain:** Personal morning start-page dashboard (local, single-user)
**Researched:** 2026-06-12
**Confidence:** HIGH for UptimeRobot API capabilities and job schema (verified via actual files and docs); HIGH for Gmail/Calendar API (verified against official docs); MEDIUM for UX patterns (synthesized from research + general dashboard design literature)

---

## Panel-by-Panel Feature Analysis

### Panel 1: Site Uptime (Core Panel)

#### What UptimeRobot's API Actually Exposes

Verified from UptimeRobot legacy API docs and v3 reference:

**Monitor object fields (from `getMonitors`):**
- `id`, `friendly_name`, `url`, `type` (HTTP/S, Keyword, Ping, Port, Heartbeat, SSL, Domain)
- `status`: 0 = paused, 1 = not checked yet, 2 = up, 8 = seems down, 9 = down
- `average_response_time` (ms)
- `create_datetime`, `monitor_interval`

**Optional parameters that enrich the response:**
- `logs=1` — returns a `logs` array per monitor. Each log entry has: `type` (2=up, 1=down, 98=paused, 99=resumed), `datetime`, `duration` (seconds the status persisted), `reason` (`{code, detail}` e.g. `{code:"200", detail:"OK"}`)
- `logs_start_date` / `logs_end_date` — filter logs to a window (critical for "since last opened" digest)
- `response_times=1` — array of `{datetime, value}` where value is ms; represents every check in the last 24 hours
- `response_times_average=30` — collapses to 30-minute bucket averages (reduces payload)
- `custom_uptime_ratio=1-7-30` — returns uptime % over 1-day, 7-day, 30-day periods in one call
- `all_time_uptime_ratio=1` — caution: "will slow down the response"

**Rate limits on free plan:** 10 req/min. The free plan also has a fixed 5-minute monitor check interval — there is no sub-5-minute freshness even if you poll aggressively. Response headers carry `X-RateLimit-Remaining`.

**Polling cadence implication:** Polling UptimeRobot every 5 minutes is perfectly safe (2 req/5 min = well within free tier). Every 60 seconds is still fine (10 req/min limit). Every 30 seconds would approach the limit if you have many API calls. Recommended: 60-second polling on page load + manual refresh button. No sub-minute value since UptimeRobot checks every 5 minutes anyway.

#### "What happened since you last opened it" Digest

The correct implementation is: store `last_opened_at` timestamp locally (localStorage or a tiny server-side file). On each open, call `getMonitors` with `logs=1&logs_start_date={last_opened_at}&logs_end_date={now}`. Parse the logs array for type=1 (down) events and summarize: "example.com was down for 14 min (03:21–03:35), recovered."

This is the core value prop. The digest must be the first thing rendered and visually dominant.

---

### Panel 2: Agent Status

#### What the Jobs Directory Actually Contains

Verified by direct file inspection of `~/.claude/jobs/`:

**Directory structure:**
```
~/.claude/jobs/
  pins.json                  # pinned job IDs (user-marked important jobs)
  {job-id-short}/
    state.json               # current job state (see schema below)
    timeline.jsonl           # append-only event log: {at, state, detail, text}
    tmp/                     # scratch space
```

**`state.json` schema (confirmed fields):**
```json
{
  "state": "blocked | done | stopped | running | failed",
  "tempo": "active | idle",
  "detail": "human-readable status string",
  "name": "auto-named job description or null",
  "intent": "/skill-name or prompt text",
  "cwd": "/absolute/path/to/project",
  "createdAt": "ISO8601",
  "updatedAt": "ISO8601",
  "sessionId": "uuid",
  "inFlight": { "tasks": 0, "queued": 0, "kinds": [] },
  "worktreePath": "/path or null",
  "backend": "daemon",
  "cliVersion": "2.x.x"
}
```

**State values observed:** `running`, `blocked` (waiting on user input), `done`, `stopped` (clean exit), and `failed` implied by bug reports.

**`timeline.jsonl` entries:** `{at, state, detail, text}` — gives a chronological story of what the job did. `detail` is the pithy one-liner; `text` includes full output.

**`pins.json`:** Contains an array of pinned job IDs — user-designated important jobs. The dashboard should surface pinned jobs prominently.

#### Deployed Agent Endpoints

No standard schema exists — each deployed agent exposes its own HTTP status endpoint. The dashboard needs to be configurable with a list of `{name, url, expectedField}` entries. The panel polls each URL and parses a user-defined field for status.

**Standard convention to adopt:** agents should return JSON with at minimum `{status: "running"|"idle"|"error", last_seen: ISO8601}`. This convention should be documented for the user's own agents.

---

### Panel 3: Email (Gmail)

#### Gmail API Capabilities (Verified)

**Listing messages:**
- `messages.list` with `q` parameter supporting full Gmail search syntax: `is:unread`, `after:2026/06/10`, `from:boss@company.com`, `label:INBOX`
- `labelIds` filter: return only messages with specific label IDs
- `maxResults` up to 500; paginated via `pageToken`
- Does NOT return full message bodies in list response — each item is just `{id, threadId}`; body requires a separate `messages.get` call

**Reading message content:**
- `messages.get` with `format=full` returns headers, body (base64 encoded), MIME parts
- `format=metadata` returns only headers (From, Subject, Date, Snippet) — much faster for triage display
- `snippet` field in list response gives ~100 chars of preview

**Triage actions (modify):**
- `messages.modify` with `addLabelIds` / `removeLabelIds`
- Archive = `removeLabelIds: ["INBOX"]`
- Mark as read = `removeLabelIds: ["UNREAD"]`
- Apply label = `addLabelIds: ["Label_12345"]`
- Batch modify: `messages.batchModify` allows up to 1000 messages in one call

**Required OAuth scopes:**
- Read-only: `https://www.googleapis.com/auth/gmail.readonly`
- Read + triage: `https://www.googleapis.com/auth/gmail.modify` (needed for archive/mark-read)
- Full access: `https://mail.google.com/` (avoid — more than needed)

**Rate limits:** Gmail API has a per-user quota of 250 quota units/second; `messages.list` = 5 units, `messages.get` = 5 units, `messages.modify` = 5 units. For a personal dashboard loading ~20-50 emails, this is not a concern.

**AI summarization flow:** Fetch subject + snippet (or full body) for each unread message, batch into a Claude prompt asking for: priority classification (urgent/informational/newsletter), one-sentence summary, and suggested action (reply needed / archive / read later). Claude is available locally as per PROJECT.md.

---

### Panel 4: Project Notes

#### File Sources

From direct file inspection of the owner's actual projects:

**GSD `STATE.md` format** (`.planning/STATE.md`):
- YAML frontmatter: `status`, `milestone`, `milestone_name`, `stopped_at`, `last_updated`, `progress` (phases/plans counts, percent complete)
- Body: Current position, phase/plan in progress, last activity date

**`TODO.md`** files: Standard markdown checklist format with `- [ ]` and `- [x]` items.

The panel should scan configured project root directories for these files and display: project name, last activity date, current status/phase, and the first 2-3 unchecked TODO items.

---

### Panel 5: Weather

**Open-Meteo API** (no API key required, free for non-commercial):
- Provide `latitude` + `longitude` → returns current conditions + hourly + daily forecast
- Current: temperature, apparent temperature, weather code (WMO code), wind speed, precipitation
- Daily: high/low, sunrise/sunset, precipitation sum, UV index, weather code
- Auto-location: browser `navigator.geolocation` API → coordinates → Open-Meteo call. No server-side IP geolocation needed since this is a local web app.
- Weather code maps to icons (WMO codes are well-documented, many open icon sets exist)

---

### Panel 6: Calendar

**Google Calendar API v3:**
- `events.list` on `calendarId=primary` with `timeMin={start-of-today}` and `timeMax={end-of-today}`
- Returns: `summary`, `start.dateTime`, `end.dateTime`, `location`, `description`, `attendees`, `htmlLink`
- All-day events use `start.date` instead of `start.dateTime`
- OAuth scope: `https://www.googleapis.com/auth/calendar.readonly`
- Can list multiple calendars in parallel if user has more than `primary`

---

### Panel 7: Quick Links

No external API. Pure local configuration. JSON/YAML file with `[{label, url, icon?}]`. Rendered as a grid of clickable tiles.

---

## Feature Landscape

### Table Stakes (Users Expect These)

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Uptime: current status per monitor (up/down/paused) | Core promise of the panel | LOW | Single `getMonitors` call; render status + name + URL |
| Uptime: "since last opened" down-event digest | Explicitly stated as core value in PROJECT.md | MEDIUM | Requires persisting `last_opened_at`; log-window API call |
| Agent status: state per local job (running/done/blocked/stopped) | Dashboard useless without knowing job states | LOW | fs read of `~/.claude/jobs/*/state.json`; no polling needed |
| Agent status: job name + last-updated timestamp | Can't identify a job without a name and age | LOW | Available directly in `state.json` |
| Email: unread count | First thing eyes go to in any email panel | LOW | Single `messages.list?q=is:unread&labelIds=INBOX` |
| Email: per-message subject + sender + snippet display | Can't triage without seeing what's there | LOW | `messages.list` with `format=metadata` |
| Email: archive action | Primary triage action; missing = panel is read-only | LOW | `messages.modify removeLabelIds: ["INBOX"]` |
| Email: mark-as-read action | Standard inbox management | LOW | `messages.modify removeLabelIds: ["UNREAD"]` |
| Project notes: file scan + display of unchecked TODOs | Reason the panel exists | MEDIUM | fs glob for `TODO.md` + `STATE.md`; parse markdown |
| Project notes: project name + last activity date | Needed to identify which project and how stale | LOW | Available from `STATE.md` frontmatter |
| Weather: current temperature + conditions | Entry-level weather expectation | LOW | Open-Meteo `current` params; auto-location via browser geolocation |
| Weather: today's high/low | Can't dress for the day without this | LOW | Open-Meteo `daily` params |
| Calendar: today's events in time order | Core utility | LOW | `events.list` with today's time window |
| Calendar: event time + title display | Minimum event info | LOW | `start.dateTime` + `summary` fields |
| Quick links: clickable links from config | The whole point of the panel | LOW | Static config render; no API |
| Last-updated timestamp per panel | Users need to know data freshness | LOW | Store fetch time per panel; display "updated 2m ago" |
| Per-panel error states | Network/auth failures must show gracefully | LOW | Each panel renders its own error UI instead of blank |
| Manual refresh per panel | User must be able to force a data refresh | LOW | Button triggers re-fetch; no full page reload |
| Dark mode | Dashboard is opened every morning; eye comfort matters | LOW | CSS custom properties; prefers-color-scheme default |

### Differentiators (Nice-to-Haves That Make It Pleasant Daily)

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Email: AI summary per message | Transforms raw inbox into "5 decisions, not 50 messages"; the named Claude integration | HIGH | Call Claude API with subject+snippet per message; batch for efficiency; adds latency |
| Email: priority classification (urgent / informational / newsletter) | Reduces scan time; action-oriented grouping | MEDIUM | Claude prompt-engineered output; or rule-based on sender/labels first |
| Uptime: response time sparkline per monitor | Shows performance trend at a glance without digging into UptimeRobot | MEDIUM | `response_times=1` param; render a tiny SVG sparkline |
| Uptime: 7-day uptime % badge per monitor | Instant SLA-at-a-glance | LOW | `custom_uptime_ratio=7` param; one extra field in same API call |
| Agent status: pinned jobs always-visible | User has already marked important jobs in `pins.json`; surface them at top | LOW | Read `pins.json`; sort pinned jobs first |
| Agent status: elapsed time for running jobs | "This job has been running for 4 hours" is actionable | LOW | `createdAt` in `state.json`; compute delta |
| Agent status: timeline last-line preview | Most recent `detail` from `timeline.jsonl` shows what the job last did | LOW | Read last line of `.jsonl`; display as subtitle |
| Project notes: STATE.md progress bar | % complete at a glance | LOW | `progress.percent` in STATE.md frontmatter |
| Weather: hourly precipitation chart (today) | Tells you when it will rain, not just if | MEDIUM | Open-Meteo `hourly` precipitation; small SVG bar chart |
| Weather: sunrise/sunset display | Useful for planning outdoor time | LOW | Open-Meteo `daily.sunrise` + `daily.sunset` |
| Calendar: video link extraction from event description | One-click join for video calls | LOW | Regex for Zoom/Meet/Teams URLs in event `description` |
| Calendar: next-event countdown | "Meeting in 23 minutes" as persistent status | LOW | Compute delta from now to next event start; update each minute |
| Auto-refresh on tab focus | Data is fresh when you actually look at it | LOW | `visibilitychange` event listener; re-fetch stale panels |
| Panel-level loading skeletons | Perceived performance; each panel loads independently | LOW | CSS skeleton animation while fetching |
| Keyboard shortcut to refresh all | Power-user ergonomic | LOW | `r` key or `Ctrl+R` bound to refresh handler |

### Anti-Features (Explicitly Do NOT Build for Solo Local v1)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Real-time WebSocket streaming for uptime | "I want instant down alerts" | UptimeRobot checks every 5 min on free plan; sub-5-min updates would show false freshness; adds server complexity with no real benefit | 60-second polling is sufficient; UptimeRobot handles alerting |
| Email composing/sending | "Since I'm triaging, might as well reply here" | Scope creep; adds OAuth scope escalation, significant UI complexity, error surface; you have a mail client | Open Gmail in new tab from the panel |
| Email full-body rendering in panel | "I want to read the whole email here" | Complex HTML email rendering is a security and layout nightmare in an iframe/div; Gmail has XSS risks | Link to Gmail thread; panel shows subject + snippet + AI summary |
| UptimeRobot self-monitoring (dashboard pings sites) | "What if UptimeRobot is slow to update?" | Rebuilds what UptimeRobot already does; adds complexity, false positives from local network conditions, maintenance burden | Trust UptimeRobot; it's the always-on monitor |
| Push notifications / desktop alerts | "Alert me when something goes down" | UptimeRobot already sends email/SMS/Slack alerts; adding a second alert layer from a tab-based app is redundant and requires browser notification permissions staying granted | UptimeRobot handles alerting; dashboard is the morning-review layer |
| Multi-calendar aggregation UI | "Show me all my calendars merged" | Google Calendar API's `events.list` already merges multiple calendars if you request each; complex merge/dedup UI adds work | Optionally configure multiple calendarIds; render events in one sorted list |
| Panel drag-to-reorder / fully custom layout | "I want to arrange panels my way" | Significant frontend complexity; for one user the layout can be hardcoded; configuration can come later | Hardcode a sensible layout; add config only if it becomes a daily pain point |
| Historical uptime charts / analytics | "Show me 90-day trends" | This is UptimeRobot's job; the dashboard is a morning glance, not an analytics tool | Link out to UptimeRobot dashboard for deep analysis |
| Task-tool sync (Linear, GitHub Issues, Todoist) | "Show me my real task list" | Adds 3+ OAuth integrations, sync state management, webhook handling; PROJECT.md explicitly defers this | File-based notes cover the v1 need |
| User accounts / login | "What if I want to share this?" | Completely out of scope; this is a local personal tool | Single-user; no auth layer |

---

## Feature Dependencies

```
[Google OAuth Token (Gmail + Calendar)]
    └──required by──> [Email: list + triage]
    └──required by──> [Calendar: events list]

[UptimeRobot API Key]
    └──required by──> [Uptime: status display]
    └──required by──> [Uptime: digest]

[last_opened_at persistence (localStorage or server)]
    └──required by──> [Uptime: "since last opened" digest]

[fs read access to ~/.claude/jobs/]
    └──required by──> [Agent status: local jobs]

[Configured project directories list]
    └──required by──> [Project notes: file scan]

[Browser geolocation API]
    └──required by──> [Weather: auto-location]
    └──resolves to coords──> [Open-Meteo API call]

[Email: per-message fetch (messages.get)]
    └──enhances──> [Email: AI summary per message]

[Agent status: state.json read]
    └──enhances──> [Agent status: timeline last-line (timeline.jsonl read)]

[UptimeRobot API: logs parameter]
    └──required by──> [Uptime: digest]
    └──enhances──> [Uptime: 7-day uptime % (custom_uptime_ratio param)]
    └──enhances──> [Uptime: response time sparkline (response_times param)]
```

### Dependency Notes

- **OAuth token before email/calendar panels:** Both Gmail and Google Calendar share the same OAuth flow (Google). A single OAuth setup gives tokens for both. This is a Phase 1 infrastructure dependency — both panels are blocked until OAuth is wired.
- **`last_opened_at` before digest:** The uptime digest is meaningless without a stored previous-open timestamp. This must be written on every dashboard open and read at the start of each session.
- **`messages.get` before AI summaries:** The list endpoint only returns snippets (~100 chars). For quality AI summaries, the full message body must be fetched. This is a sequential dependency that adds latency to the email panel.
- **pins.json is optional enhancement:** Agent panel works without it; pins just affect sort order.

---

## MVP Definition

### Launch With (v1)

- [ ] **Uptime panel: monitor status + since-last-opened digest** — Core value prop; without it the dashboard has no reason to exist
- [ ] **Uptime panel: last_opened_at persistence** — Required for digest; simple localStorage write
- [ ] **Agent status: local jobs from ~/.claude/jobs/** — Owner uses Claude Code heavily; daily utility from day one
- [ ] **Email panel: unread list with subject/sender/snippet** — Minimum useful triage surface
- [ ] **Email panel: archive + mark-as-read actions** — Without triage actions, it's just a read-only inbox duplicate
- [ ] **Gmail OAuth setup** — Blocks email panel; must be first
- [ ] **Google Calendar OAuth (shared flow)** — Can reuse Google OAuth setup from Gmail
- [ ] **Calendar panel: today's events** — Low complexity; high daily value
- [ ] **Weather panel: current conditions + today high/low** — Open-Meteo is zero-auth; straightforward
- [ ] **Project notes: scan TODO.md + STATE.md in configured dirs** — Owner already has these files; immediate value
- [ ] **Quick links: configurable link grid** — Trivial to implement; removes daily tab-hopping
- [ ] **Per-panel error + empty states** — Required for daily use; silent failures are unacceptable
- [ ] **Last-updated indicators per panel** — Data freshness visibility
- [ ] **Manual refresh per panel** — Essential for daily use tool
- [ ] **Dark mode (prefers-color-scheme)** — Dashboard is opened every morning; must not be harsh

### Add After Validation (v1.x)

- [ ] **Email: AI summary per message via Claude** — High value but adds latency; ship basic triage first, layer in summaries once the panel works
- [ ] **Agent status: deployed agent HTTP endpoints** — Local jobs are the primary need; deployed agents can follow
- [ ] **Uptime: response time sparklines** — Nice visual; low priority vs core function
- [ ] **Uptime: 7-day uptime % badges** — One parameter addition; easy win once core uptime works
- [ ] **Calendar: next-event countdown + video link extraction** — Polish; add once base calendar works daily
- [ ] **Auto-refresh on tab focus** — Good ergonomic; add after core panels are stable
- [ ] **Agent status: timeline last-line preview** — Adds depth; easy once state.json is reading cleanly

### Future Consideration (v2+)

- [ ] **Email: AI priority classification** — Requires tuning; add after AI summary ships and is trusted
- [ ] **Weather: hourly precipitation chart** — Extra visual complexity; core weather is sufficient
- [ ] **Panel order configuration** — Only needed if daily use reveals friction
- [ ] **Additional calendar IDs** — Only needed if owner uses multiple calendars actively
- [ ] **Task-tool sync for project notes** — PROJECT.md explicitly defers; file-based is sufficient for v1

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Uptime: status + digest | HIGH | MEDIUM | P1 |
| Agent status: local jobs | HIGH | LOW | P1 |
| Email: unread list + triage actions | HIGH | MEDIUM | P1 |
| Gmail OAuth | HIGH | MEDIUM | P1 |
| Calendar: today's events | HIGH | LOW | P1 |
| Weather: current + today forecast | MEDIUM | LOW | P1 |
| Project notes: file scan | MEDIUM | LOW | P1 |
| Quick links | MEDIUM | LOW | P1 |
| Dark mode | HIGH | LOW | P1 |
| Per-panel error/empty states | HIGH | LOW | P1 |
| Email: AI summary via Claude | HIGH | HIGH | P2 |
| Uptime: response time sparklines | MEDIUM | MEDIUM | P2 |
| Uptime: 7-day uptime % | LOW | LOW | P2 |
| Calendar: video link + countdown | MEDIUM | LOW | P2 |
| Agent status: deployed endpoints | MEDIUM | MEDIUM | P2 |
| Auto-refresh on focus | MEDIUM | LOW | P2 |
| Agent status: timeline preview | LOW | LOW | P2 |
| Email: priority classification | MEDIUM | HIGH | P3 |
| Weather: hourly chart | LOW | MEDIUM | P3 |
| Panel order config | LOW | HIGH | P3 |

**Priority key:**
- P1: Must have for launch
- P2: Should have, add when possible
- P3: Nice to have, future consideration

---

## Cross-Cutting Dashboard Features

### Manual Refresh vs Auto-Refresh

**Manual refresh (per panel):** Required for P1. Each panel has a refresh button that triggers a re-fetch. No full-page reload.

**Auto-refresh cadence by panel:**
- Uptime: 60-second interval (UptimeRobot free plan checks every 5 min; 60s polling is the sensible cadence respecting the 10 req/min limit)
- Agent status: 30-second interval (filesystem read, no rate limit)
- Email: manual-only at initial open; auto-refresh on tab focus (email is a morning action, not real-time)
- Calendar: 5-minute interval (events don't change frequently)
- Weather: 30-minute interval (weather doesn't change minute-to-minute)
- Project notes: manual-only (file reads; changes rarely during a dashboard session)
- Quick links: static; no refresh needed

**Auto-refresh on tab focus (v1.x):** When the dashboard tab regains focus after >5 minutes of inactivity, refresh all panels that have stale data (age > their auto-refresh interval). Uses `document.visibilitychange`.

### Last-Updated Indicators

Every panel displays a relative timestamp: "updated 3m ago". Updated on each successful fetch. Shows "stale" state visually when data is older than 2× the panel's refresh interval.

### Error States Per Panel

Each panel is independently failable. Error state shows: error type (network, auth, rate limit), last successful update time, and a retry button. Panels do not block each other. OAuth token expiry shows an auth-specific prompt, not a generic error.

### Empty States Per Panel

- Uptime digest: "No outages since you last opened dailydash" (positive state, not blank)
- Agent status: "No running jobs"
- Email: "Inbox is clear"
- Calendar: "Nothing scheduled today"
- Project notes: "No projects configured — add paths in settings"

### Panel Configuration

v1 config approach: a single JSON/YAML file read by the server at startup (not a UI). Contains:
- `uptimerobot_api_key`
- `google_oauth_credentials` path
- `agent_endpoints: [{name, url}]`
- `project_dirs: ["/path/to/project", ...]`
- `quick_links: [{label, url}]`
- `calendar_ids: ["primary"]`

No in-dashboard config UI in v1. Edit the file and restart.

### Theming / Dark Mode

Default: `prefers-color-scheme: dark` respected. CSS custom properties for all colors. No theme switcher UI required in v1 — the OS preference is sufficient.

---

## Sources

- UptimeRobot API (legacy docs): https://uptimerobot.com/api/legacy/
- UptimeRobot v3 API: https://uptimerobot.com/api/v3/
- UptimeRobot response time blog post: https://uptimerobot.com/blog/response-time-data-is-now-available-with-the-api/
- UptimeRobot free plan limits: https://stillup.org/blog/uptimerobot-free-plan-limits
- Gmail API: list messages: https://developers.google.com/workspace/gmail/api/guides/list-messages
- Gmail API: messages.modify: https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/modify
- Google Calendar API v3 events.list (Java client reference): https://googleapis.dev/java/google-api-services-calendar/latest/com/google/api/services/calendar/Calendar.Events.List.html
- Open-Meteo docs: https://open-meteo.com/en/docs
- Claude Code .claude directory docs: https://code.claude.com/docs/en/claude-directory
- Claude Code jobs state.json: directly inspected on owner's machine at ~/.claude/jobs/
- Dashboard design patterns: https://dashboarddesignpatterns.github.io/
- AI email triage UX patterns: https://get-alfred.ai/blog/what-is-ai-inbox-triage

---

*Feature research for: dailydash personal morning dashboard*
*Researched: 2026-06-12*
