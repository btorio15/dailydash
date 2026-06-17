---
phase: quick-260617-ie4
verified: 2026-06-17T13:42:00Z
status: human_needed
score: 7/7 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Open the dashboard in a browser. Verify the email panel shows only emails from the time window (longer of now−24h / lastOpenedAt). Pin an email via the hover action, then refresh the page and restart the server — confirm the email stays pinned at the top."
    expected: "Pinned email persists across browser refresh and server restart. windowStart is correctly applied (emails from before the window are absent)."
    why_human: "Requires live Gmail OAuth credentials plus a server restart to verify DB persistence and correct window filtering end-to-end."
  - test: "With a live Gmail account, send yourself a spam email to the inbox (or search for one already there). Confirm the email panel never shows spam."
    expected: "No spam emails appear in the panel regardless of whether they are unread."
    why_human: "Requires a real Gmail inbox with spam — cannot simulate in unit tests without live OAuth."
  - test: "In the browser, click the Pin button on an email row. Confirm the email jumps to the top Pinned section immediately (optimistic update) and that the unread badge count does NOT increment for a pinned-but-read email."
    expected: "Optimistic re-order is visible instantly. Badge count equals windowed unread only."
    why_human: "Optimistic mutation visual feedback and badge accuracy require a live browser session with authenticated Gmail data."
  - test: "Find or send an email with a very long subject line (80+ characters). Confirm the subject wraps to multiple lines without clipping or ellipsis."
    expected: "Subject spans multiple lines. No text is cut off. Sender line remains single-line."
    why_human: "CSS layout wrapping requires a real browser render — jsdom does not apply layout."
---

# Quick Task 260617-ie4: Email Panel Rework Verification Report

**Task Goal:** Rework email panel with time-windowed unread view (R1), SQLite pinning (R2), wrapping text (R3), spam exclusion (R4), windowed badge count, and removal of "~25 shown" caption logic.
**Verified:** 2026-06-17T13:42:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Email panel shows only unread inbox emails since windowStart = LONGER of (now−24h) or lastOpenedAt | VERIFIED | `computeWindowStart()` in `server/providers/email.ts` line 85: `return Math.min(twentyFourHoursAgoMs, lastOpenedAtMs)` — Math.min correctly selects the earlier epoch ms (longer lookback). Tests confirm 48h-ago lastOpenedAt yields 48h window, 1h-ago yields 24h window. |
| 2 | Spam is excluded from the email list (Gmail query carries -in:spam) | VERIFIED | `server/providers/email.ts` line 137: `q: \`is:unread in:inbox -in:spam after:${epochSeconds}\`` |
| 3 | A pinned email always shows at the top in its own pinned section, even if read or older than the window, until unpinned | VERIFIED | Provider prepends pinned group before windowed list (lines 224: `[...pinnedGroup, ...dedupedWindowed]`). EmailPanel splits on `isPinned` and renders a "Pinned" labeled section at top. Test: pinned-but-read email with no UNREAD label appears in output with isPinned:true. |
| 4 | Pins persist across server restarts (stored in pinned_emails SQLite table) | VERIFIED | `pinnedEmails` table exists in `server/db/schema.ts` (lines 28–31). Migration `0001_pinned_emails.sql` creates `CREATE TABLE \`pinned_emails\`` — applied at startup via `runMigrations()`. Journal has 2 entries confirming the migration is in the journal-based mechanism. |
| 5 | Clicking pin/unpin on a row toggles the pin optimistically and re-orders the email | VERIFIED | `usePinEmail` in `client/src/lib/api.ts` (lines 493–532): onMutate cancels queries, snapshots, flips isPinned optimistically; onSettled invalidates. EmailPanel passes `onPin`/`onUnpin` to each row with `pinEmail({ id, pinned: true/false })`. Test: pin button click calls mutate with correct args. |
| 6 | Email subject and snippet wrap to multiple lines with no clipping/ellipsis | VERIFIED | `EmailPanel.tsx` lines 413–438: subject span has `wordBreak: 'break-word'`, `overflowWrap: 'anywhere'`, `display: 'block'` — no `whiteSpace: 'nowrap'`, no `textOverflow: 'ellipsis'`, no `overflow: 'hidden'`. (The sender line at line 381–385 intentionally keeps `whiteSpace: 'nowrap'`/`textOverflow: 'ellipsis'` — correct per spec.) Test asserts `whiteSpace !== 'nowrap'` on subject and snippet elements. |
| 7 | Header unread badge reflects windowed unread count; pinned-but-read emails do not increment it | VERIFIED | `unreadCount` is computed in provider as `windowedEmails.filter(e => e.isUnread).length` (line 171) — pinned group is excluded. Badge in EmailPanel (lines 607–625) gates on `unreadCount > 0 && authenticated`. Test: pinned-but-read scenario yields unreadCount = 3 (not 4). |

**Score:** 7/7 truths verified

---

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `server/db/schema.ts` | pinnedEmails Drizzle table (message_id PK, pinned_at) | VERIFIED | Lines 28–31: `sqliteTable('pinned_emails', { messageId: text('message_id').primaryKey(), pinnedAt: integer('pinned_at').notNull() })` |
| `server/db/migrations/0001_pinned_emails.sql` | CREATE TABLE pinned_emails migration | VERIFIED | 4-line file with correct DDL: `CREATE TABLE \`pinned_emails\` (\`message_id\` text PRIMARY KEY NOT NULL, \`pinned_at\` integer NOT NULL)` |
| `server/providers/email.ts` | Window computation, -in:spam, pinned merge, isPinned, window-based unreadCount | VERIFIED | All behaviors present and substantive. `isPinned` on EmailMessage (line 51), `computeWindowStart` (lines 78–86), Gmail query (line 137), pinned merge (lines 174–222), windowed unreadCount (line 171). |
| `server/routes/email.ts` | GET /email reads lastOpenedAt query param and forwards to provider | VERIFIED | Lines 25–27: validates `lastOpenedAt` via date parse (mirrors uptime.ts). Line 36: `emailProvider.getOrFetch(300_000, lastOpenedAt)`. |
| `server/routes/email-pin.ts` | POST /api/email/pin Zod-validated; toggles pinned_emails + cache bust | VERIFIED | Zod schema lines 32–35. safeParse → 400 on invalid. DB insert/delete (lines 58–64). `emailProvider.invalidate()` line 68. Returns `{ ok: true }`. |
| `client/src/lib/api.ts` | useEmail keyed on lastOpenedAt, isPinned on EmailMessage, usePinEmail | VERIFIED | `isPinned: boolean` on `EmailMessage` (line 289). `useEmail` reads `useUIStore` lastOpenedAt, `queryKey: ['email', lastOpenedAt]` (lines 360–367). `usePinEmail` (lines 493–532). `fetchEmail` appends `?lastOpenedAt=${encodeURIComponent(lastOpenedAt)}` (line 328). |
| `client/src/components/panels/EmailPanel.tsx` | lastOpenedAt wiring, wrapping subject/snippet, pin button + pinned section, badge/caption cleanup | VERIFIED | Imports `usePinEmail` (line 45). Pinned section header "Pinned" (line 700). Subject/snippet wrap styles (lines 413–439). `~25 shown` absent. Badge at lines 607–625. |

---

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `EmailPanel.tsx` | `useEmail` (api.ts) | reads lastOpenedAt from useUIStore, passes to query key | WIRED | Line 568: `useEmail()` is called; `useEmail` internally reads `useUIStore((s) => s.lastOpenedAt)` |
| `api.ts (useEmail)` | `GET /api/email?lastOpenedAt=` | fetchEmail(lastOpenedAt) appends encoded param | WIRED | Line 328: `?lastOpenedAt=${encodeURIComponent(lastOpenedAt)}` when non-null |
| `server/routes/email.ts` | `emailProvider.getOrFetch(maxAgeMs, lastOpenedAt)` | route forwards validated lastOpenedAt | WIRED | Line 36: `emailProvider.getOrFetch(300_000, lastOpenedAt)` |
| `server/providers/email.ts` | `pinned_emails` table via db | select pinned ids, messages.get METADATA, merge above window set | WIRED | Lines 174–224: `db.select().from(pinnedEmails).orderBy(pinnedEmails.pinnedAt).all()` then Gmail fetch loop |
| `api.ts (usePinEmail)` | `POST /api/email/pin` | optimistic mutation posts `{ id, pinned }` | WIRED | Line 499: `fetch('/api/email/pin', { method: 'POST', body: JSON.stringify({ id, pinned }) })` |

All 5 key links: WIRED.

---

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `EmailPanel.tsx` | `emails`, `unreadCount`, `authenticated` | `useEmail()` → `fetchEmail()` → `GET /api/email` → `emailProvider.getOrFetch()` → Gmail API | Yes — Gmail `messages.list` + `messages.get` (mocked in tests; real OAuth in production) | FLOWING |
| `EmailPanel.tsx` (pinned section) | `pinnedEmails` (client filter) | Server-merged `isPinned:true` rows from provider reading `pinned_emails` DB table | Yes — `db.select().from(pinnedEmails).orderBy().all()` returns real DB rows | FLOWING |
| `usePinEmail` | mutation result | `POST /api/email/pin` → `db.insert/delete(pinnedEmails)` → `emailProvider.invalidate()` | Yes — real DB write, cache bust confirmed | FLOWING |

---

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Math.min direction correct (earlier = longer lookback) | Read `email.ts` line 85 | `Math.min(twentyFourHoursAgoMs, lastOpenedAtMs)` | PASS |
| Gmail query contains all required clauses | Read `email.ts` line 137 | `is:unread in:inbox -in:spam after:${epochSeconds}` | PASS |
| `~25 shown` removed | `grep "~25 shown" EmailPanel.tsx` | 0 matches | PASS |
| `emailPinRoute` mounted at `'/'` in app.ts | Read `app.ts` line 35 | `app.route('/', emailPinRoute)` | PASS |
| `emailProvider.invalidate()` called in pin route | Read `email-pin.ts` line 68 | Present and wired | PASS |
| Full test suite green | `npx vitest run` | 24 test files, 242 tests passed, 0 failed | PASS |
| Server typecheck | `npx tsc -p server/tsconfig.json --noEmit` | No output (clean) | PASS |

---

### Anti-Patterns Found

| File | Pattern | Severity | Finding |
|------|---------|----------|---------|
| `EmailPanel.tsx` (sender span) | `whiteSpace: 'nowrap'`, `textOverflow: 'ellipsis'` | Info | Intentional: sender name is spec'd as single-line. Not on subject/snippet. Comment on line 405 explicitly calls out that R3 applies to subject/snippet only. |
| All modified files | TBD / FIXME / XXX | None | Zero debt markers found |
| All modified files | Hardcoded hex colors | None | Zero hex values found; all colors use `var(--)` CSS variables (Pillar 3 preserved at 4/4) |
| `EmailPanel.tsx` | `paddingLeft: '14px'` | None (removed) | Tokenized to `'calc(6px + var(--space-2))'` per plan |
| `EmailPanel.tsx` | `gap: '4px'` | None (removed) | Replaced by `marginTop: 'var(--space-1)'` per plan |

No blockers found.

---

### Human Verification Required

The following behaviors require a live browser session with Gmail OAuth — they cannot be verified by static code analysis or unit tests.

#### 1. Window filtering with real Gmail data

**Test:** Open the dashboard. Note the lastOpenedAt value. Confirm email panel shows only emails received since `max(lastOpenedAt, now−24h)` — i.e., the older of the two. Emails older than the window should be absent.
**Expected:** Only emails within the computed window appear. If last opened 3 days ago, the window extends 3 days back.
**Why human:** Requires live Gmail OAuth and real inbox data with dated emails spanning the window boundary.

#### 2. Pin persistence across server restart

**Test:** Pin an email via the hover action. Observe it moves to the "Pinned" section. Stop the Hono server and restart it. Reload the browser. Confirm the email is still pinned.
**Expected:** The pinned email remains in the pinned section after both browser reload and server restart (SQLite-persisted).
**Why human:** Requires running the actual server, writing to the SQLite DB, and restarting the process.

#### 3. Spam exclusion in live inbox

**Test:** With a Gmail account that has unread spam or a spam email that slipped through to inbox, confirm the panel never shows it.
**Expected:** No spam-categorized emails appear, even if unread.
**Why human:** Requires real Gmail data with spam messages.

#### 4. Wrapping subject/snippet in real browser

**Test:** Find or send an email with a subject line longer than the panel width (80+ characters). Open the dashboard and confirm the subject wraps to 2+ lines with no clipping.
**Expected:** Subject and snippet wrap fully. Sender name stays single-line (truncated if needed).
**Why human:** CSS `wordBreak: 'break-word'` / `overflowWrap: 'anywhere'` require a real browser layout engine; jsdom does not compute CSS layout.

---

### Gaps Summary

None — all 7 must-have truths are VERIFIED in the codebase. The 4 human verification items are live-OAuth-only checks that cannot be falsified or confirmed without a running browser session with real Gmail data. They are classified as human_needed per the task instructions, not as failures.

---

_Verified: 2026-06-17T13:42:00Z_
_Verifier: Claude (gsd-verifier)_
