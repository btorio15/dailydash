---
phase: 4
slug: google-oauth-email-calendar
status: approved
nyquist_compliant: true
wave_0_complete: true
created: 2026-06-17
---

# Phase 4 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.
> Source: 04-RESEARCH.md § Validation Architecture (test map + mocking strategy).

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.8 |
| **Config file** | `vitest.config.ts` (root) — server tests → node env, client → jsdom |
| **Quick run command** | `npm test -- --run <file>` |
| **Full suite command** | `npm test -- --run` |
| **Estimated runtime** | ~5–10s |

**Mocking (all external I/O mocked in unit tests):**
- `vi.mock('googleapis', ...)` — mock OAuth2 / gmail / calendar services.
- `vi.mock('@napi-rs/keyring', ...)` — mock `Entry` (Keychain unavailable in CI/tests).
- SQLite token store: use an in-memory / temp-file DB in tests.

---

## Sampling Rate

- **After every task commit:** `npm test -- --run <task's test file>`
- **After every plan wave:** `npm test -- --run` (full suite)
- **Before `/gsd:verify-work`:** full suite green
- **Max feedback latency:** <10s

---

## Per-Task Verification Map

| Req | Behavior | Test Type | Automated Command | Wave 0 |
|-----|----------|-----------|-------------------|--------|
| AUTH-01 | OAuth URL has correct scopes + access_type=offline | unit | `npm test -- --run server/auth/oauth.test.ts` | ✅ |
| AUTH-01 | Callback exchanges code → stores token (keychain + DB) | unit (mock keyring+DB) | `npm test -- --run server/auth/routes.test.ts` | ✅ |
| AUTH-02 | `OAuth2Client.on('tokens')` → updates SQLite access token | unit | `npm test -- --run server/auth/oauth.test.ts` | ✅ |
| EM-01 | EmailProvider returns ~25 emails (from/subject/snippet) | unit (mock googleapis) | `npm test -- --run server/providers/email.test.ts` | ✅ |
| EM-02 | Unread count from `labels.get(INBOX).messagesUnread` | unit | same | ✅ |
| EM-03 | Archive → `messages.modify removeLabelIds:['INBOX']` | unit | `npm test -- --run server/routes/email-modify.test.ts` | ✅ |
| EM-04 | Mark-read → `messages.modify removeLabelIds:['UNREAD']` | unit | same | ✅ |
| EM-05 | Apply-label → `messages.modify addLabelIds:[id]` | unit | same | ✅ |
| CL-01 | Calendar filters declined, separates all-day, time-ordered | unit (mock googleapis) | `npm test -- --run server/providers/calendar.test.ts` | ✅ |
| EM-01/CL-01 | EmailPanel / CalendarPanel render states + connect/reconnect | component | `npm test -- --run client/src/components/panels/EmailPanel.test.tsx` / `CalendarPanel.test.tsx` | ✅ |

*Status: ⬜ pending · ✅ green · ❌ red*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Instructions |
|----------|-------------|------------|--------------|
| Live OAuth consent completes; token stored | AUTH-01 | Requires real Google account + browser consent (cannot mock the human approval) | User completes the "Connect Google" flow once; verify panels populate |
| Auto-refresh works after access token expires (~1h) | AUTH-02 | Requires real elapsed time + live Google token endpoint | Leave dashboard open >1h (or fast-forward by clearing access token); confirm panels keep working without re-consent |

---

## Wave 0 Requirements

- [x] Install deps: `googleapis`, `@napi-rs/keyring` (NOT `keyring-node`), `better-sqlite3`, `drizzle-orm`, `drizzle-kit` — and fix `package.json`'s missing runtime `dependencies` block.
- [x] Verify native modules load on this Node (`@napi-rs/keyring`, `better-sqlite3`); if they fail on Node 25.8.1, document Node 22 LTS fallback.
- [x] SQLite setup: `server/db/` schema + client singleton + startup migration (first DB in the project: `~/.config/dailydash/state.db`).
- [x] Google Cloud Console setup checklist task (user-facing): create OAuth client, add localhost redirect, publish consent screen to "In Production".
- [x] RED test stubs: `server/auth/oauth.test.ts`, `server/auth/routes.test.ts`, `server/providers/email.test.ts`, `server/routes/email-modify.test.ts`, `server/providers/calendar.test.ts`, `client/.../EmailPanel.test.tsx`, `client/.../CalendarPanel.test.tsx`.

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies (two AUTH behaviors are manual-only by nature — live consent + real-time refresh)
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers deps + DB + test stubs + the manual Cloud Console checklist
- [x] No watch-mode flags
- [x] `nyquist_compliant: true`

**Approval:** approved 2026-06-17
