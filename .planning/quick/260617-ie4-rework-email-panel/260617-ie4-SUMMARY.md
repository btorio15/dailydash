---
phase: quick-260617-ie4
plan: "01"
subsystem: email
tags: [email, pinning, time-window, sqlite, react, hono, tdd]
dependency_graph:
  requires: [server/db/schema.ts, server/providers/email.ts, server/routes/email.ts, client/src/lib/api.ts, client/src/components/panels/EmailPanel.tsx]
  provides: [pinned_emails table, windowed email view, pin endpoint, usePinEmail hook, EmailPanel with pinned section]
  affects: [EmailPanel, emailProvider, email route, api.ts]
tech_stack:
  added: []
  patterns: [Drizzle journal migration, window-aware cache invalidation, optimistic pin mutation, TDD RED/GREEN]
key_files:
  created:
    - server/db/migrations/0001_pinned_emails.sql
    - server/db/migrations/meta/0001_snapshot.json
    - server/routes/email-pin.ts
  modified:
    - server/db/schema.ts
    - server/db/migrations/meta/_journal.json
    - server/providers/email.ts
    - server/providers/email.test.ts
    - server/routes/email.ts
    - server/app.ts
    - client/src/lib/api.ts
    - client/src/components/panels/EmailPanel.tsx
    - client/src/components/panels/EmailPanel.test.tsx
decisions:
  - "windowStart uses cached lastOpenedAt string (not computed epoch ms) for cache equality check — avoids sub-millisecond drift false misses on null→null comparisons"
  - "Drizzle select chain uses .all() for better-sqlite3 sync mode (not direct iteration of SQLiteSelectBase)"
  - "Pin/unpin buttons are opacity:0 until hover/focus — stays tab-reachable (D-03 accessibility preserved)"
  - "captionOverride removed entirely; overflow footer gates on 100-email safety cap being reached"
  - "Test mock uses dual chain: .limit().get() for google_tokens, .orderBy().all() for pinnedEmails"
metrics:
  duration: "~30 min"
  completed: "2026-06-17"
  tasks: 4
  files: 9
---

# Quick Task 260617-ie4: Email Panel Rework Summary

**One-liner:** Time-windowed unread email view with local SQLite pinning, spam exclusion, wrapping text, and windowed badge count replacing the fixed 25-cap + labels.get approach.

## What Was Built

### Task 1: pinned_emails table + migration (5798ee8)
Added `pinnedEmails` Drizzle table (`message_id PK text, pinned_at integer NOT NULL`) to `server/db/schema.ts`. Generated migration `0001_pinned_emails.sql` via `drizzle-kit generate` (journal-based, numbered SQL + meta/_journal.json + 0001_snapshot.json). Renamed from generated `0001_ambiguous_falcon` to `0001_pinned_emails`; updated journal tag to match. `runMigrations()` at startup creates the table automatically.

### Task 2: EmailProvider rework (bacd012)
- **Window computation:** `windowStart = Math.min(now − 24h, lastOpenedAtMs)` — lower epoch ms = earlier instant = longer lookback. When `lastOpenedAt` is null, uses `now − 24h`.
- **Gmail query:** `is:unread in:inbox -in:spam after:<epochSeconds>` with `maxResults: 100`.
- **`unreadCount`:** windowed unread count only (replaces `labels.get(INBOX).messagesUnread`).
- **Pinned merge:** reads `pinned_emails` via `db.select().from(pinnedEmails).orderBy(pinnedAt).all()`, fetches METADATA for each, marks `isPinned: true`, prepends above windowed list.
- **Deduplication:** a pinned id present in the windowed set appears once (in pinned group).
- **404 pinned ids:** skipped and auto-unpinned from `pinned_emails` via `db.delete().where().run()`.
- **`getOrFetch` window-awareness:** caches the `lastOpenedAt` string (not epoch ms) for equality comparison; re-fetches when the string differs.
- **CR-02 preserved:** `AUTH_ERROR` path nulls `cachedData`, `lastFetchedAt`, `cachedLastOpenedAt`.
- **Route:** `email.ts` validates `lastOpenedAt` query param (mirrors `uptime.ts`) and passes to `getOrFetch`.
- **EM-02 test updated:** windowed count contract (not `labels.get` 42) asserted; new tests cover window query, spam filter, pinned merge, dedup, 404 skip, window-awareness.

### Task 3: Pin endpoint + usePinEmail (3d144c6)
- **`server/routes/email-pin.ts`:** `POST /api/email/pin` with Zod body `{ id: string.min(1), pinned: boolean }`; `safeParse → 400` on invalid/non-JSON. `pinned:true` → insert; `pinned:false` → delete; then `emailProvider.invalidate()`. No Gmail call. Returns `{ ok: true }` / 500 on DB error.
- **`server/app.ts`:** mounted `emailPinRoute` at `'/'` (same pattern as `emailModifyRoute`).
- **`client/src/lib/api.ts`:** added `isPinned: boolean` to `EmailMessage`; added `usePinEmail` optimistic mutation mirroring `useArchiveEmail` (cancel+snapshot → setQueryData → onError restore → onSettled invalidate).

### Task 4: EmailPanel rework (b0f33f6)
- **`useEmail` wiring:** reads `lastOpenedAt` from `useUIStore`; `queryKey: ['email', lastOpenedAt]`; `fetchEmail(lastOpenedAt)` appends `?lastOpenedAt=${encodeURIComponent(lastOpenedAt)}` when non-null.
- **Wrap layout (R3):** subject and snippet are `display: block` with `wordBreak: 'break-word'` and `overflowWrap: 'anywhere'` — no `white-space: nowrap`, no `text-overflow: ellipsis`. Sender line stays single-line (intentional).
- **Token discipline:** `paddingLeft: 'calc(6px + var(--space-2))'` replaces `paddingLeft: '14px'`; `marginTop: 'var(--space-1)'` replaces `gap: '4px'`. CSS variables only.
- **Pin/Unpin toggle (R2):** each row has Pin / Unpin button alongside Archive / Mark read. Pinned rows show `PinOff` "Unpin"; unpinned rows show `Pin` "Pin".
- **Pinned section:** `pinnedEmails.filter(e => e.isPinned)` rendered in a labeled group at the top with a `<Pin>` icon + "Pinned" header. "Recent" sub-header separates if windowed emails also exist.
- **Badge:** unchanged semantics — `unreadCount > 0 && authenticated`; `unreadCount` is now windowed (server side), so no client logic change needed.
- **`~25 shown` caption removed:** `CAP=25`, `showOverflow=unreadCount>25`, and `captionOverride` logic deleted. `captionOverride` prop no longer passed to `PanelShell`. Overflow footer now gates on `emails.length >= 100`.
- **Tests:** pinned section renders; pin/unpin buttons fire mutation; subject/snippet have no `white-space:nowrap`; no `~25 shown` text.

## Test Results

**Before:** 230 tests (baseline per plan)
**After:** 242 tests (+12 new tests across email.test.ts and EmailPanel.test.tsx)
**Suite:** 24 test files, 242 passed, 0 failed.

Server typecheck: `npx tsc -p server/tsconfig.json --noEmit` — clean (no errors).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Drizzle select not directly iterable**
- **Found during:** Task 2 implementation
- **Issue:** `db.select().from(pinnedEmails).orderBy(pinnedEmails.pinnedAt)` returns `SQLiteSelectBase` which is not iterable with `for...of` in TypeScript strict mode.
- **Fix:** Added `.all()` to the chain: `db.select().from(pinnedEmails).orderBy(pinnedEmails.pinnedAt).all()`. Also updated test mock to return `{ all: vi.fn().mockReturnValue(rows) }` from `orderBy()`.
- **Files modified:** `server/providers/email.ts`, `server/providers/email.test.ts`
- **Commit:** 3d144c6

**2. [Rule 1 - Bug] Window-awareness: epoch ms comparison causes constant cache miss**
- **Found during:** Task 2 test (getOrFetch window-awareness)
- **Issue:** `cachedWindowStart` stored the computed epoch ms (`now - 24h`), but every call to `computeWindowStart(null)` produces a slightly different value (milliseconds differ). This meant `cachedWindowStart === windowStart` was never true for `null` inputs, causing every `getOrFetch` to re-fetch even within TTL.
- **Fix:** Replaced `cachedWindowStart: number | null` with `cachedLastOpenedAt: string | null | undefined`. Compare the original `lastOpenedAt` string instead of derived epoch ms. `null === null` works correctly.
- **Files modified:** `server/providers/email.ts`
- **Commit:** 3d144c6

### Drizzle-kit Migration Rename
Per plan constraints, the tool-generated `0001_ambiguous_falcon.sql` was renamed to `0001_pinned_emails.sql` and the journal `tag` field updated to match. This is expected plan behavior, not a deviation.

## Known Stubs

None — all functionality is wired end-to-end:
- `pinned_emails` DB table created by migration at startup
- `POST /api/email/pin` writes to DB and busts cache
- `usePinEmail` sends real HTTP mutation
- `EmailPanel` renders from live `useEmail` data

## Deferred Items

- **D-04/D-06: Rollback error-flash** — out of scope per plan task 4 note. When the optimistic pin mutation fails, `onError` restores the cache but no user-visible error toast is shown. Will need a future task.
- **LabelPicker applied-label check** — referenced in plan as deferred; not addressed here.

## Threat Flags

No new threat surface beyond what the plan's threat model covers:
- `POST /api/email/pin`: Zod-validated (T-IE4-01)
- `GET /api/email?lastOpenedAt=`: date-validated (T-IE4-02)
- Subject/snippet: React text children only (T-IE4-04)
- maxResults 100 cap retained (T-IE4-05)

## Self-Check: PASSED

| Item | Status |
|------|--------|
| server/db/migrations/0001_pinned_emails.sql | FOUND |
| server/routes/email-pin.ts | FOUND |
| server/providers/email.ts | FOUND |
| client/src/components/panels/EmailPanel.tsx | FOUND |
| .planning/quick/260617-ie4-rework-email-panel/260617-ie4-SUMMARY.md | FOUND |
| Commit 5798ee8 (Task 1: schema+migration) | VERIFIED |
| Commit bacd012 (Task 2: provider rework) | VERIFIED |
| Commit 3d144c6 (Task 3: pin endpoint + client hooks) | VERIFIED |
| Commit b0f33f6 (Task 4: EmailPanel rework) | VERIFIED |
| Full test suite: 242 passed, 0 failed | PASSED |
| Server typecheck: clean | PASSED |
