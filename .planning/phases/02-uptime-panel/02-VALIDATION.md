---
phase: 2
slug: uptime-panel
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-06-13
---

# Phase 2 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.
> Derived from `02-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.8 (established Phase 1) |
| **Config file** | `vitest.config.ts` (root; `environmentMatchGlobs` routes server→node, client→jsdom) |
| **Quick run command** | `npm test -- --reporter=verbose <file>` |
| **Full suite command** | `npm test` |
| **Estimated runtime** | ~5–10 seconds |

---

## Sampling Rate

- **After every task commit:** Run `npm test -- --reporter=verbose <task's test file>`
- **After every plan wave:** Run `npm test` (full suite — all existing + new tests green)
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** ~10 seconds

---

## Per-Task Verification Map

| Requirement | Behavior | Test Type | Automated Command | File Exists |
|-------------|----------|-----------|-------------------|-------------|
| UP-01 | Monitor status codes map to 'up'/'down'/'paused'/'unknown' | unit | `npm test -- server/providers/uptime.test.ts` | ❌ W0 |
| UP-01 | Monitor sort order: down → paused → up | unit | `npm test -- server/providers/uptime.test.ts` | ❌ W0 |
| UP-02 | Digest: type=1 logs after `lastOpenedAt` → DigestEntry with correct duration | unit | `npm test -- server/providers/uptime.test.ts` | ❌ W0 |
| UP-02 | Digest: ongoing outage (status 8/9, started before lastOpenedAt) → "ongoing" entry | unit | `npm test -- server/providers/uptime.test.ts` | ❌ W0 |
| UP-02 | Digest: clean session → empty digest | unit | `npm test -- server/providers/uptime.test.ts` | ❌ W0 |
| UP-02 | Digest entries sorted most-recent-first | unit | `npm test -- server/providers/uptime.test.ts` | ❌ W0 |
| UP-03 | `getOrFetch(60_000)` serves cache within 60s; calls API once | unit | `npm test -- server/providers/uptime.test.ts` | ❌ W0 |
| UP-03 | `getOrFetch(60_000)` re-fetches after 60s | unit | `npm test -- server/providers/uptime.test.ts` | ❌ W0 |
| UP-03 | `/api/uptime` returns `PanelResponse` envelope (data, lastFetchedAt, error) | integration | `npm test -- server/routes/uptime.test.ts` | ❌ W0 |
| UP-03 | `/api/uptime` returns config state when `uptimeRobotApiKey` absent | integration | `npm test -- server/routes/uptime.test.ts` | ❌ W0 |
| UX-01 | `UptimePanel` renders skeleton when `isLoading` | unit (jsdom) | `npm test -- client/src/components/panels/UptimePanel.test.tsx` | ❌ W0 |
| UX-01 | `UptimePanel` renders error state when `isError` | unit (jsdom) | `npm test -- client/src/components/panels/UptimePanel.test.tsx` | ❌ W0 |
| UX-01 | `UptimePanel` renders config/empty state when no monitors & no key | unit (jsdom) | `npm test -- client/src/components/panels/UptimePanel.test.tsx` | ❌ W0 |
| UX-02 | `formatLastUpdated` → "Updated just now" for <60s | unit | `npm test -- client/src/lib/format.test.ts` | ❌ W0 |
| UX-02 | `formatLastUpdated` → "Updated Nm ago" for N minutes | unit | `npm test -- client/src/lib/format.test.ts` | ❌ W0 |
| UX-03 | Refresh button click calls `refetch()` | unit (jsdom) | `npm test -- client/src/components/panels/UptimePanel.test.tsx` | ❌ W0 |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `server/providers/uptime.test.ts` — UP-01, UP-02, UP-03 provider-level behaviors (status mapping, digest algorithm incl. ongoing-outage edge case, cache TTL)
- [ ] `server/routes/uptime.test.ts` — UP-03 route-level; follows `load.test.ts` pattern with `DAILYDASH_CONFIG_DIR` + `vi.stubGlobal('fetch', ...)` to mock the UptimeRobot API
- [ ] `client/src/components/panels/UptimePanel.test.tsx` — UX-01, UX-03 panel states (loading/error/empty + refresh)
- [ ] `client/src/lib/format.test.ts` — UX-02 timestamp + duration formatting utilities

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Live status renders against the real UptimeRobot account | UP-01 | Requires a real API key + live monitors; cannot assert exact monitor set in CI | Add `uptimeRobotApiKey` to `~/.config/dailydash/secrets.json`, load dashboard, confirm each monitor's real state matches the UptimeRobot web UI |
| Digest reflects a real outage since last open | UP-02 | Requires a real down event between two opens | Open dashboard, (simulate/observe) a monitor going down, reopen, confirm the digest lists it with duration |

---

## Validation Sign-Off

- [ ] All tasks have automated verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter (set by plan-checker / planner once tasks map cleanly)

**Approval:** pending
