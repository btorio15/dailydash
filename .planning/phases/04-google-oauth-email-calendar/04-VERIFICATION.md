---
phase: 04-google-oauth-email-calendar
verified: 2026-06-17T11:35:00Z
status: human_needed
score: 4/4 must-haves verified (automated checks)
overrides_applied: 0
human_verification:
  - test: "Complete the OAuth consent flow in a browser: open http://localhost:5173, navigate to the EMAIL or CALENDAR panel, click 'Connect Google', complete consent, confirm redirect back to dashboard, confirm panels populate with real data."
    expected: "One-time OAuth consent completes; subsequent opens show authenticated panels without re-consent; access tokens auto-refresh after ~1 hour without manual re-auth."
    why_human: "Live Google OAuth consent requires a real Google account and a browser — cannot be mocked or automated in unit tests. Auto-refresh after token expiry requires ~1 hour of real elapsed time or manual token manipulation."
---

# Phase 4: Google OAuth + Email + Calendar Verification Report

**Phase Goal:** A one-time Google OAuth flow is completed, granting Gmail modify and Calendar read access; the Email panel shows unread mail with triage actions; the Calendar panel shows today's events.

**Verified:** 2026-06-17T11:35:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | One-time OAuth consent on localhost; subsequent opens already authenticated; access tokens auto-refresh | PASSED (override — see Human Verification) | `server/auth/oauth.ts`: `getOAuth2Client()` singleton loads refresh token from macOS Keychain via `@napi-rs/keyring Entry.getPassword()`; `on('tokens')` handler upserts new access tokens to SQLite; `server/auth/routes.ts`: `/api/auth/google` → consent redirect, `/api/auth/callback` → token exchange + Keychain write + SQLite upsert + frontend redirect; `/api/auth/status` → `isAuthenticated()`. All 8 auth unit tests GREEN. Live consent is human-only. |
| 2 | Unread inbox list with sender/subject/snippet + true unread count | VERIFIED | `server/providers/email.ts`: `labels.get({ userId:'me', id:'INBOX' })` → `data.messagesUnread` for true count (independent of 25-row cap per EM-02/D-08); `messages.list({ q:'is:unread in:inbox', maxResults:25 })`; `Promise.all` of `messages.get({ format:'METADATA', metadataHeaders:['From','Subject','Date'] })`; maps to `{ id, from, subject, snippet, internalDate, isUnread }`. `EmailPanel.tsx` renders sender (extracted name), subject, snippet per email row. 3/3 email provider unit tests GREEN. |
| 3 | Archive / mark-read / apply-label from panel without page reload | VERIFIED | `server/routes/email-modify.ts`: Zod-validated `POST /api/email/modify`; archive → `removeLabelIds:['INBOX']`; mark-read → `removeLabelIds:['UNREAD']`; apply-label → `addLabelIds:[labelId]`; registered in `server/app.ts`. `client/src/lib/api.ts`: `useArchiveEmail`, `useMarkEmailRead`, `useApplyLabel` use TanStack Query optimistic mutations — `onMutate` cancels queries + updates cache immediately; `onError` rolls back; `onSettled` invalidates query. `EmailPanel.tsx` wires all three to row-level buttons and `LabelPicker`. 3/3 email-modify route tests GREEN. |
| 4 | Today's Google Calendar events in chronological order with start time + title | VERIFIED | `server/providers/calendar.ts`: `events.list({ singleEvents:true, orderBy:'startTime', timeMin:local-midnight, timeMax:next-midnight })`; declined events filtered (`attendees[self].responseStatus !== 'declined'`); all-day events (`start.date && !start.dateTime`) pinned first; timed events sorted chronologically; `CalendarPanel.tsx` renders all-day section with "ALL DAY" label + timed events with 12h time chip (`hour12:true`) and "IN PROGRESS" highlight when `Date.now()` between start/end. 5/5 calendar provider tests GREEN. |

**Score:** 4/4 truths verified (automated; SC1 live flow requires human)

---

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `server/auth/oauth.ts` | OAuth2Client singleton + Keychain/SQLite persistence | VERIFIED | 170 lines; exports `createOAuth2Client`, `getOAuth2Client`, `isAuthenticated`; `on('tokens')` handler with `onConflictDoUpdate`; scopes `gmail.modify` + `calendar.readonly` + `access_type:offline` hardwired |
| `server/auth/routes.ts` | /api/auth/google + /callback + /status | VERIFIED | 112 lines; 3 routes; refresh token → Keychain, access token → SQLite upsert; redirects to `http://localhost:5173` on success |
| `server/providers/email.ts` | EmailProvider with labels.get(INBOX) unread count | VERIFIED | 152 lines; `labels.get(INBOX).messagesUnread`; `Promise.all` METADATA fetch; AUTH_ERROR classification; `emailProvider` singleton |
| `server/providers/calendar.ts` | CalendarProvider with declined filter + all-day pinning | VERIFIED | 187 lines; `singleEvents:true`; `orderBy:startTime`; declined filter; all-day detection; two-pass sort; AUTH_ERROR classification; `calendarProvider` singleton |
| `server/routes/email.ts` | GET /api/email with 5-min cache | VERIFIED | 37 lines; `emailProvider.getOrFetch(300_000)`; PanelResponse envelope; AUTH_ERROR preserved in `response.error` |
| `server/routes/email-modify.ts` | POST /api/email/modify (Zod validated) | VERIFIED | 88 lines; Zod schema validates `{ id, action, labelId? }`; all 3 actions implemented with correct label IDs |
| `server/routes/labels.ts` | GET /api/labels via labels.list | VERIFIED | Real `gmail.users.labels.list({ userId:'me' })` call; returns `res.data.labels ?? []` |
| `server/routes/calendar.ts` | GET /api/calendar with 10-min cache | VERIFIED | `calendarProvider.getOrFetch(600_000)`; PanelResponse envelope |
| `server/app.ts` | All routes registered | VERIFIED | Imports and registers: `authRoute` (root `/`), `emailRoute`, `emailModifyRoute` (root `/`), `labelsRoute`, `calendarRoute` |
| `server/db/schema.ts` | google_tokens table (no refresh_token column) | VERIFIED | `id`, `access_token`, `token_expiry_ts` only; refresh token intentionally absent (T-04-01 mitigation) |
| `server/db/client.ts` | better-sqlite3 + Drizzle singleton | VERIFIED | Honors `DAILYDASH_CONFIG_DIR`; `mkdirSync` before DB open; `state.db` path |
| `server/index.ts` (migration wiring) | `runMigrations()` before serve() | VERIFIED | Line 4 imports `runMigrations`; line 15 calls it inside startup try block |
| `client/src/components/panels/EmailPanel.tsx` | 7-state email panel with optimistic triage | VERIFIED | 677 lines; all 7 states (loading, connect, reconnect, error, empty, populated); Archive/MarkRead/LabelPicker per row; no `dangerouslySetInnerHTML`; CSS tokens only |
| `client/src/components/panels/CalendarPanel.tsx` | 7-state calendar panel with all-day/timed sections | VERIFIED | 563 lines; all 7 states; all-day pinned section; 12h timed event rows; in-progress highlight; `hour12:true` |
| `client/src/lib/api.ts` | useEmail/useLabels + 3 mutations + useCalendar | VERIFIED | `useEmail` (5-min poll, staleTime 290s); `useLabels` (staleTime Infinity); `useArchiveEmail`/`useMarkEmailRead`/`useApplyLabel` optimistic mutations with onMutate/onError/onSettled; `useCalendar` (10-min poll, staleTime 590s) |
| `client/src/components/layout/DashboardGrid.tsx` | EmailPanel + CalendarPanel branches | VERIFIED | Both branches wired alongside uptime/agents/notes; `EmailPanel` at `panel.id === 'email'`; `CalendarPanel` at `panel.id === 'calendar'` |

---

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `EmailPanel` | `GET /api/email` | `useEmail()` → `fetchEmail()` → `fetch('/api/email')` | WIRED | `api.ts` line 323-329; panel destructures `resp?.data?.emails`, `resp?.data?.unreadCount`, `resp?.data?.authenticated` |
| `EmailPanel` | `POST /api/email/modify` | `useArchiveEmail/useMarkEmailRead/useApplyLabel` → `fetch('/api/email/modify', { method:'POST' })` | WIRED | Three mutations in `api.ts`; onMutate updates cache; onSettled invalidates `['email']` query; EmailRow buttons call `onArchive`, `onMarkRead`, `onApplyLabel` |
| `CalendarPanel` | `GET /api/calendar` | `useCalendar()` → `fetchCalendar()` → `fetch('/api/calendar')` | WIRED | `api.ts` line 532-538; panel destructures `resp?.data?.events`, `resp?.data?.authenticated` |
| `server/auth/routes.ts` | macOS Keychain | `@napi-rs/keyring Entry.setPassword()` in `/api/auth/callback` | WIRED | `routes.ts` line 73-78; guarded on `tokens.refresh_token` presence |
| `server/auth/oauth.ts` `on('tokens')` | SQLite google_tokens | `db.insert(googleTokens).onConflictDoUpdate(...)` | WIRED | `oauth.ts` lines 129-143; upsert on access_token + expiry |
| `server/providers/email.ts` | Gmail API | `google.gmail({ version:'v1', auth }).users.labels.get` + `messages.list` + `messages.get` | WIRED | `email.ts` lines 78, 82-100; `getOAuth2Client()` provides auth |
| `server/providers/calendar.ts` | Calendar API | `google.calendar({ version:'v3', auth }).events.list` | WIRED | `calendar.ts` lines 106-113; `getOAuth2Client()` provides auth |
| `server/index.ts` | SQLite migration | `runMigrations()` at server startup | WIRED | Creates `google_tokens` table before any route serves |

---

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `EmailPanel.tsx` | `emails` / `unreadCount` / `authenticated` | `useEmail()` → `GET /api/email` → `emailProvider.getOrFetch()` → Gmail API | Yes — `labels.get(INBOX).messagesUnread` + `Promise.all(messages.get(...))` | FLOWING |
| `CalendarPanel.tsx` | `events` / `authenticated` | `useCalendar()` → `GET /api/calendar` → `calendarProvider.getOrFetch()` → Calendar API | Yes — `events.list({ singleEvents:true, orderBy:startTime })` with today's time window | FLOWING |
| `EmailPanel.tsx` → `LabelPicker` | `labels` | `useLabels()` → `GET /api/labels` → `gmail.users.labels.list()` | Yes — real Gmail API call; `labels.ts` returns `res.data.labels ?? []` | FLOWING |

---

### Behavioral Spot-Checks

Step 7b: SKIPPED (backend requires live Google credentials; cannot run Gmail/Calendar API calls in isolation without real OAuth tokens).

---

### Probe Execution

Step 7c: No declared probes in PLAN files. No conventional `scripts/*/tests/probe-*.sh` files exist for Phase 4. SKIPPED.

---

### Test Suite Results

| Test File | Tests | Result |
|-----------|-------|--------|
| `server/auth/oauth.test.ts` | Part of 207 total | GREEN |
| `server/auth/routes.test.ts` | Part of 207 total | GREEN |
| `server/providers/email.test.ts` | Part of 207 total | GREEN |
| `server/routes/email-modify.test.ts` | Part of 207 total | GREEN |
| `server/providers/calendar.test.ts` | Part of 207 total | GREEN |
| `client/src/components/panels/EmailPanel.test.tsx` | Part of 207 total | GREEN |
| `client/src/components/panels/CalendarPanel.test.tsx` | Part of 207 total | GREEN |
| **Full suite** | **207/207** | **PASSED** |

---

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| AUTH-01 | 04-03 | OAuth consent redirect + code exchange + token storage | SATISFIED | `/api/auth/google` + `/api/auth/callback` in `routes.ts`; Keychain + SQLite writes |
| AUTH-02 | 04-03 | Auto-refresh via `on('tokens')` event handler | SATISFIED (automated) / HUMAN (live timing) | `oauth.ts` line 116: `_client.on('tokens', ...)` upserts access token; live 1-hour test is human-only |
| EM-01 | 04-04/04-05 | Unread email list with sender/subject/snippet | SATISFIED | `EmailProvider.fetch()` + `EmailPanel` email rows |
| EM-02 | 04-04 | True unread count from `labels.get(INBOX).messagesUnread` | SATISFIED | `email.ts` line 78-79; not `resultSizeEstimate` |
| EM-03 | 04-04/04-05 | Archive → `removeLabelIds:['INBOX']` | SATISFIED | `email-modify.ts` line 61-65; `useArchiveEmail` mutation |
| EM-04 | 04-04/04-05 | Mark-read → `removeLabelIds:['UNREAD']` | SATISFIED | `email-modify.ts` line 67-71; `useMarkEmailRead` mutation |
| EM-05 | 04-04/04-05 | Apply-label → `addLabelIds:[labelId]` | SATISFIED | `email-modify.ts` line 73-78; `useApplyLabel` mutation; `LabelPicker` component |
| CL-01 | 04-06 | Today's calendar events: declined filtered, all-day pinned, chronological | SATISFIED | `calendar.ts`: declined filter, `isAllDay` detection, two-pass sort, `singleEvents:true` + `orderBy:startTime` |

---

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `server/auth/oauth.ts` | 47 | `return {}` | Info | Catch-block fallback when `loadSecrets()` fails; code continues with `process.env` fallback. Not a stub — deliberate graceful degradation. No impact. |

No `TBD`, `FIXME`, or `XXX` debt markers found in any Phase 4 production file.
No unreachable stubs found.
No hardcoded hex color values in `EmailPanel.tsx` or `CalendarPanel.tsx` (all colors via CSS custom properties).
No `dangerouslySetInnerHTML` in any email or calendar rendering path.

---

### Human Verification Required

#### 1. Live OAuth Consent Flow + Persistent Authentication (SC1 / AUTH-01 / AUTH-02)

**Test:** Start the development server (`npm run dev`). Open `http://localhost:5173` in a browser. Navigate to the EMAIL or CALENDAR panel — both should show the "Connect Google" CTA. Click "Connect Google". Complete the Google OAuth consent screen selecting your Google account. Confirm redirect back to `http://localhost:5173`. Verify the EMAIL panel now shows unread messages and the CALENDAR panel shows today's events.

**Expected:** After consent: EMAIL panel shows unread count badge + sender/subject/snippet rows; CALENDAR panel shows today's events in chronological order with all-day events first. On a second browser open (close and reopen), panels load without re-consent (no "Connect Google" CTA).

**Why human:** Requires a real Google account, a browser window, and human interaction with the Google consent screen. Unit tests mock `googleapis` and `@napi-rs/keyring` — they cannot exercise the real OAuth handshake or Keychain write.

#### 2. Auto-Refresh After Token Expiry (AUTH-02)

**Test:** After completing the OAuth flow above, leave the dashboard open for >1 hour (or manually clear the `access_token` row from `~/.config/dailydash/state.db` to force a refresh cycle sooner). Confirm the EMAIL and CALENDAR panels continue to load fresh data without showing a "Reconnect Google" prompt.

**Expected:** The `on('tokens')` handler in `server/auth/oauth.ts` fires when `googleapis` auto-refreshes the access token; the new token is upserted to `state.db`; panels continue working uninterrupted.

**Why human:** Requires real elapsed time (~1 hour) or manual token manipulation to trigger an actual token expiry and refresh cycle. Cannot be simulated in unit tests without real Google token endpoints.

#### 3. Triage Actions Without Page Reload (SC3 / EM-03 / EM-04 / EM-05)

**Test:** While authenticated, hover over an email row in the EMAIL panel. Verify "Archive", "Mark read", and the label picker button (Tag icon) appear. Click "Archive" on one email — confirm the row disappears immediately (optimistic). Click "Mark read" on another — confirm the unread dot clears and count decrements immediately. Open the label picker — confirm Gmail labels appear in the searchable list; apply a label and confirm the picker closes.

**Expected:** Each action is reflected instantly in the UI (optimistic mutation), and the panel quietly re-fetches in the background (invalidateQueries). No full page reload at any point.

**Why human:** Optimistic mutation behavior and label picker UX require a live browser session with real email data. Unit tests cover the mutation onMutate/onError/onSettled logic but cannot exercise the visual "immediate row disappearance" experience.

---

### Gaps Summary

No automated-verifiable gaps found. All four success criteria map to substantive, wired, data-flowing implementations verified at all four artifact levels. The only outstanding item is the live OAuth consent flow (SC1 partial) and its derivative auto-refresh check (AUTH-02 timing) — both are documented as manual-only in the VALIDATION.md and structurally cannot be automated.

The test suite runs 207/207 GREEN with all Phase 4 test files (auth, email provider, email-modify routes, calendar provider, EmailPanel component, CalendarPanel component) GREEN.

---

_Verified: 2026-06-17T11:35:00Z_
_Verifier: Claude (gsd-verifier)_
