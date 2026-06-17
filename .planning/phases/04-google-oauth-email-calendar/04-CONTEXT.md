# Phase 4: Google OAuth + Email + Calendar - Context

**Gathered:** 2026-06-17
**Status:** Ready for planning

<domain>
## Phase Boundary

A one-time Google OAuth connect (Gmail `modify` + Calendar `readonly`, with automatic background token refresh) that powers two new dashboard panels:
- **Email panel** — unread inbox list (sender, subject, snippet) + total unread count, with per-email triage: archive, mark-read, apply label.
- **Calendar panel** — today's Google Calendar events in chronological order (start time + title).

Requirements: AUTH-01, AUTH-02, EM-01, EM-02, EM-03, EM-04, EM-05, CL-01.

**Highest-risk phase** (per ROADMAP risk flag): OAuth consent screen must be published to "In production" before the first real token is stored, or refresh tokens expire every 7 days; email content is untrusted input.

</domain>

<decisions>
## Implementation Decisions

### OAuth connect & failure UX
- **D-01:** First-run consent is triggered by a **"Connect Google" CTA in the Email and Calendar panels' empty state** — both panels render their normal shell with a connect button until authenticated. No separate setup screen, no auto-redirect. Consistent with the states-as-props panel pattern from Phases 1–3.
- **D-02:** On token expiry / refresh failure / revoked access, the affected panel shows a **panel-local error state with a "Reconnect" button**; the rest of the dashboard (uptime, agents, notes, weather, quick links) keeps working. Matches the degrade-don't-crash model. A single successful connect authorizes both panels (shared Google account/token).

### Email triage actions
- **D-03:** Triage actions (archive / mark-read / apply-label) are **hover-reveal icon buttons** on each email row — visible on hover, and on keyboard focus for accessibility. Keeps the day-to-day list clean.
- **D-04:** Actions use **optimistic update + rollback on failure** (TanStack Query mutations): the row updates/disappears immediately; if the Gmail API call fails, roll back and show an error. Satisfies "reflected without a page reload."
- **D-05:** Label application offers **all of the user's Gmail labels in a searchable picker** (fetched via the labels API, cacheable). Not a configured subset.
- **D-06:** Archive and mark-read apply **immediately, with no undo toast and no confirm dialog** (Gmail archive is reversible in Gmail itself). Lowest-friction triage.

### Email list scope
- **D-07:** **Claude email summarization is DEFERRED** — NOT in this phase. Phase 4 ships OAuth + list/count/triage + calendar only. Summarization (with prompt-injection hardening, `@anthropic-ai/sdk` wiring, and AI eval) becomes its own focused phase. See Deferred Ideas.
- **D-08:** The Email panel shows the **most recent ~25 unread emails, newest first**. The total unread count (EM-02) reflects the **true** number even when more than 25 exist (count is independent of the rendered cap).

### Calendar event display
- **D-09:** **Declined events are hidden.** All-day events render **pinned at the top**, then timed events in chronological order. "Today" = local midnight-to-midnight.
- **D-10:** Event start times use **12-hour format** (e.g., `9:30 AM`) — owner locale is en-US.

### Claude's Discretion
- Backend `PanelProvider` + Hono `PanelResponse` route structure for email/calendar (mirror the Phase 2–3 provider/route pattern).
- OAuth implementation mechanics: `googleapis` `OAuth2Client`, the exact localhost redirect URI, the auth-callback route, and the connect/exchange flow — researcher/planner decide within the locked UX (D-01/D-02).
- Token storage mechanics per CLAUDE.md: refresh token in macOS keychain via `keyring-node`; access token + `token_expiry_ts` in SQLite. Background refresh scheduling (node-cron vs on-demand-on-expiry) is planner's call.
- Per-panel poll cadence (CLAUDE.md suggests email ~5 min, calendar ~10 min) — planner/researcher tune.
- In-progress-event highlight, exact label-picker affordance, snippet length/truncation, unread visual emphasis, and loading/error/empty copy — reuse the established panel + copy conventions.
- Exact scopes are fixed by constraints: Gmail `modify`, Calendar `readonly`.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase definition & requirements
- `.planning/ROADMAP.md` — Phase 4 section, especially the **risk flag** (consent screen must be "In production"; email content untrusted)
- `.planning/REQUIREMENTS.md` — AUTH-01, AUTH-02, EM-01..EM-05, CL-01

### Stack & secrets (locked in project instructions)
- `CLAUDE.md` — `googleapis` (Gmail v1 + Calendar v3, `OAuth2Client`, auto token refresh), `@anthropic-ai/sdk` (deferred this phase), `keyring-node` (refresh token), SQLite via Drizzle/better-sqlite3 (access-token metadata), node-cron (background refresh). Also documents the secrets model (refresh token in keychain, access token + expiry in DB).

### Established patterns to mirror (Phases 1–3)
- `server/providers/uptime.ts` — `PanelProvider` class + singleton export analog for new email/calendar providers
- `server/routes/uptime.ts` / `server/app.ts` — Hono route returning the `PanelResponse` envelope + registration
- `client/src/lib/api.ts` — TanStack Query polling hook pattern (`useUptime`/`useAgents`/`useNotes`)
- `client/src/components/panels/UptimePanel.tsx` / `AgentsPanel.tsx` — states-as-props panel + `PanelShell`; row action patterns
- `client/src/components/panels/panel-registry.ts` — the `email` and `calendar` slots already exist as placeholders (staggerIndex 1 and 5)
- `server/config/loader.ts` + `server/config/schemas.ts` — config.json shape (`calendarIds` already present in `AppConfigSchema`)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `PanelShell`, `ErrorBlock`, `EmptyBlock`, `PanelSkeletons` — reuse for Email/Calendar shells, the Connect CTA empty state, and the Reconnect error state.
- TanStack Query hook pattern in `client/src/lib/api.ts` — add `useEmail`/`useCalendar`; add mutation hooks for the triage actions (optimistic + rollback).
- `panel-registry.ts` already reserves `email` (label EMAIL, Mail icon) and `calendar` (label CALENDAR, Calendar icon) slots — wire the real components into `DashboardGrid` the same way `agents`/`notes` were.
- `AppConfigSchema.calendarIds` already exists — Calendar provider can read it (default to primary calendar if empty).

### Established Patterns
- Degrade-don't-crash + per-panel error isolation (Phases 2–3) — D-02 reconnect state fits this directly.
- `PanelResponse<T>` envelope + `getOrFetch` provider contract — email/calendar providers follow it.

### Integration Points
- New auth-callback route in the Hono app (localhost redirect target) — new surface; planner designs it.
- Secret storage: first integration of `keyring-node` (refresh token) + SQLite token-metadata table — new infra this phase.
- **Blocker to resolve early:** `package.json` currently declares **zero runtime `dependencies`** despite the source importing `hono`, `clsx`, etc. Phase 4 must add `googleapis`, `keyring-node` (and later `@anthropic-ai/sdk`) — the missing `dependencies` block should be fixed as part of this phase's setup so a clean install works.

</code_context>

<specifics>
## Specific Ideas

- Single Google account (owner: paartorio@gmail.com); all data is the owner's own.
- Local-only: OAuth redirect lands on localhost; no third-party hosting of tokens.
- One connect authorizes both Email and Calendar (single consent, both scopes).

</specifics>

<deferred>
## Deferred Ideas

- **Claude email summarization** (per-email or digest) — explicitly deferred from Phase 4 to its own phase. Pulls in `@anthropic-ai/sdk`, prompt-injection hardening (wrap untrusted email content in structural delimiters per the ROADMAP risk flag), and AI evaluation/guardrails. Candidate for `/gsd-ai-integration-phase`. PROJECT.md lists it as an active requirement, so it remains on the roadmap — just not here.
- **Email composing/sending** — out of scope per PROJECT.md (read + triage only).
- **Undo toast / confirm dialogs** for triage — considered, declined (D-06); revisit only if accidental archives become a problem.
- **Configured label subset** — considered, declined in favor of the full label picker (D-05); could add a "favorites" config later if the picker gets unwieldy.

</deferred>

---

*Phase: 04-google-oauth-email-calendar*
*Context gathered: 2026-06-17*
