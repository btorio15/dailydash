---
phase: 3
slug: filesystem-panels
status: approved
nyquist_compliant: true
wave_0_complete: true
created: 2026-06-16
---

# Phase 3 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.
> Source: 03-RESEARCH.md § Validation Architecture + per-plan `<verify>/<automated>` blocks.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.8 |
| **Config file** | `vitest.config.ts` (root) — routes `server/**/*.test.ts` → node env, `client/src/**/*.test.{ts,tsx}` → jsdom |
| **Quick run command** | `npm test -- --run <file>` (scoped to the task's test file) |
| **Full suite command** | `npm test -- --run` |
| **Estimated runtime** | ~10 seconds (full suite); <3s per scoped file |

---

## Sampling Rate

- **After every task commit:** Run the scoped `npm test -- --run <file>` for that task
- **After every plan wave:** Run `npm test -- --run` (full suite)
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** <10 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 03-01-01 | 03-01 | 1 | AG-01/02/03 | — | N/A (test authoring) | unit | `npm test -- --run server/providers/agents.test.ts` | ❌ W0 (RED) | ⬜ pending |
| 03-01-02 | 03-01 | 1 | AG-01/02/03 | T-03-01..03 | Zod safeParse + per-item degrade; path-traversal guard `resolve().startsWith(JOBS_DIR)` | unit | `npm test -- --run server/providers/agents.test.ts` | ✅ | ⬜ pending |
| 03-02-01 | 03-02 | 1 | NT-01/02 | — | N/A (test authoring) | unit | `npm test -- --run server/providers/notes.test.ts` | ❌ W0 (RED) | ⬜ pending |
| 03-02-02 | 03-02 | 1 | NT-01/02 | T-03-04..07 | Per-project try/catch degrade; only typed fields emitted (no raw file content) | unit | `npm test -- --run server/providers/notes.test.ts` | ✅ | ⬜ pending |
| 03-03-01 | 03-03 | 2 | AG-01 | T-03-08 | PanelResponse envelope; route catches provider error | unit | `npm test -- --run server/routes/agents.test.ts` | ❌ W0 (RED) | ⬜ pending |
| 03-03-02 | 03-03 | 2 | AG-01 | — | N/A (hook + types) | component | `npm test -- --run client/src/components/panels/AgentsPanel.test.tsx \|\| tsc --noEmit` | ✅ | ⬜ pending |
| 03-03-03 | 03-03 | 2 | AG-01/03 | — | React text children (XSS-safe render); UNREADABLE badge | component | `npm test -- --run client/src/components/panels/AgentsPanel.test.tsx` | ❌→✅ W0 | ⬜ pending |
| 03-04-01 | 03-04 | 3 | NT-01 | T-03-09 | PanelResponse envelope; route catches provider error | unit | `npm test -- --run server/routes/notes.test.ts` | ❌ W0 (RED) | ⬜ pending |
| 03-04-02 | 03-04 | 3 | NT-01 | — | N/A (hook + types) | component | `npm test -- --run client/src/components/panels/ProjectNotesPanel.test.tsx \|\| tsc --noEmit` | ✅ | ⬜ pending |
| 03-04-03 | 03-04 | 3 | NT-01/02 | — | React text children (XSS-safe render); graceful "No status"/"No TODOs" | component | `npm test -- --run client/src/components/panels/ProjectNotesPanel.test.tsx` | ❌→✅ W0 | ⬜ pending |
| 03-05-01 | 03-05 | 4 | AG-03/NT-01/02 | T-03-11 | Backup config.json before edit; uniquely-named `zz-uat` fixtures | e2e setup | `curl -sf localhost:4000/api/agents && curl -sf localhost:4000/api/notes` | ✅ | ⬜ pending |
| 03-05-02 | 03-05 | 4 | SC1–SC4 | — | Playwright MCP browser_snapshot per criterion | e2e (MCP) | Playwright MCP interactive — manual-only per D-17 | ✅ | ⬜ pending |
| 03-05-03 | 03-05 | 4 | — | T-03-11 | Full teardown; no `zz-uat-*` leftovers; config restored byte-for-byte | e2e teardown | `test ! -e ~/.claude/jobs/zz-uat-malformed && echo TEARDOWN_CLEAN` | ✅ | ⬜ pending |
| 03-05-04 | 03-05 | 4 | SC1–SC4 | — | Human visual confirmation | checkpoint:human-verify | manual checkpoint | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

**Coverage check:** AG-01, AG-02, AG-03, NT-01, NT-02 each map to at least one automated unit task plus a component/e2e task. No 3 consecutive tasks lack an automated verify (the single human checkpoint 03-05-04 is preceded by three automated e2e tasks).

---

## Wave 0 Requirements

- [x] `server/providers/agents.test.ts` — covers AG-01, AG-02, AG-03 (created RED in 03-01-01) — `DAILYDASH_JOBS_DIR` + `mkdtempSync` temp-dir harness
- [x] `server/providers/notes.test.ts` — covers NT-01, NT-02 (created RED in 03-02-01) — `DAILYDASH_CONFIG_DIR` + `mkdtempSync` temp-dir harness
- [x] `server/routes/agents.test.ts` / `server/routes/notes.test.ts` — route envelope coverage (created RED in 03-03-01 / 03-04-01)
- [x] `client/src/components/panels/AgentsPanel.test.tsx` — covers AG-01, AG-03, UX-03 (created in 03-03-03) — `vi.mock('@/lib/api')`
- [x] `client/src/components/panels/ProjectNotesPanel.test.tsx` — covers NT-01, NT-02, UX-03 (created in 03-04-03) — `vi.mock('@/lib/api')`

*Existing infrastructure (Vitest config, jsdom/node env routing, `vi.mock` and `mkdtempSync` patterns from Phase 1/2 `uptime.test.ts`/`UptimePanel.test.tsx`) covers all phase requirements — no framework install needed.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| End-to-end panel render in a real browser (SC1–SC4) | AG-01/02/03, NT-01/02 | Visual confirmation of live filesystem reads, pinned ordering, UNREADABLE degrade, and TODO rendering against real `~/.claude/jobs/` + project dirs — `@playwright/test` intentionally NOT added (D-17) | 03-05: seed fixtures (03-05-01) → drive Playwright MCP `browser_snapshot`/`browser_take_screenshot` per SC (03-05-02) → human-verify checkpoint (03-05-04) → teardown (03-05-03) |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies (the one human checkpoint is by design per D-14)
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (4 test files created RED in their owning plans)
- [x] No watch-mode flags (all commands use `--run`)
- [x] Feedback latency < 10s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-06-16
