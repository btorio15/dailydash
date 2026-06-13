---
phase: 1
slug: foundation-design-system
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-06-13
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.x (jsdom env for client, node env for server) |
| **Config file** | `vitest.config.ts` (root) — Wave 0 creates this |
| **Quick run command** | `vitest run` |
| **Full suite command** | `vitest run --coverage` |
| **Estimated runtime** | ~10 seconds |

---

## Sampling Rate

- **After every task commit:** Run `vitest run`
- **After every plan wave:** Run `vitest run --coverage`
- **Before `/gsd:verify-work`:** Full suite must be green + manual OS-theme toggle verification
- **Max feedback latency:** ~10 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| W0 | — | 0 | infra | — | N/A | setup | `vitest run` (exits 0, 0 tests) | ❌ W0 | ⬜ pending |
| FND-02 | TBD | ≥1 | FND-02 | — | Browser never calls external APIs; all `/api/*` served by local Hono | integration | `vitest run server/routes/load.test.ts` | ❌ W0 | ⬜ pending |
| FND-03 | TBD | ≥1 | FND-03 | T-secrets | `secrets.json` outside repo, gitignored, never in any API/browser response | manual + unit | `git check-ignore ~/.config/dailydash/secrets.json` + `grep -rE '#[0-9a-fA-F]{3,6}\|apiKey' client/dist/` returns 0 | ❌ W0 | ⬜ pending |
| FND-04 | TBD | ≥1 | FND-04 | T-config | Config loaded at startup; Zod rejects invalid shapes | unit | `vitest run server/config/loader.test.ts` | ❌ W0 | ⬜ pending |
| FND-05 | TBD | ≥1 | FND-05 | — | `lastOpenedAt` written atomically; `state.json` survives restart | unit | `vitest run server/routes/load.test.ts` | ❌ W0 | ⬜ pending |
| UX-04 | TBD | ≥1 | UX-04 | — | Dark tokens on `:root`; light overrides under `@media (prefers-color-scheme: light)`; no `.dark` class | unit (CSS) + manual | grep asserts media-query block present, no `.dark{` selector; manual OS toggle | ❌ W0 | ⬜ pending |
| UX-05 | TBD | ≥1 | UX-05 | — | All 7 panels render in 3-col bento grid, no overflow at 100dvh | component | `vitest run client/src/components/layout/DashboardGrid.test.tsx` | ❌ W0 | ⬜ pending |
| UX-08 | TBD | ≥1 | UX-08 | — | No hard-coded hex / magic numbers in component code; tokens only | lint/grep | `grep -rE '#[0-9a-fA-F]{3,6}' client/src/components/` returns 0 matches | ❌ W0 | ⬜ pending |
| FND-01 | TBD | final | FND-01 | — | Single `npm run dev` starts Vite + Hono; shell opens in browser | smoke/manual | `npm run dev` — manual verification | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

*Note: Task IDs resolve to concrete `{N}-{plan}-{task}` form once the planner assigns plans/waves. The requirement → test mapping above is the binding contract regardless of final task numbering.*

---

## Wave 0 Requirements

- [ ] `vitest.config.ts` — root Vitest config with jsdom + React plugin (client) and node env (server)
- [ ] `client/src/test-setup.ts` — `@testing-library/jest-dom` import
- [ ] `server/config/loader.test.ts` — Zod validation unit tests (valid + invalid config/secrets shapes)
- [ ] `server/routes/load.test.ts` — `lastOpenedAt` read/write + atomic-write + restart-survival unit tests
- [ ] `client/src/components/layout/DashboardGrid.test.tsx` — 7 panels rendered, no overflow *(co-authored TDD-style within Plan 01-03 Task 1 — written before the grid components are wired in that same task, not in a separate preceding wave, since the grid depends on tokens + shadcn primitives from Plan 01-02)*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Single start command opens the shell | FND-01 | Spawns two long-lived dev processes (Vite + Hono) — not unit-testable | Run `npm run dev`; open `http://localhost:5173`; confirm all 7 named placeholder panels render with shimmer skeletons |
| Live OS theme switch re-renders with no reload | UX-04 | Depends on OS `prefers-color-scheme` + browser repaint | Toggle macOS appearance light↔dark while the page is open; shell colors flip instantly, no manual toggle, no page reload |
| Secrets absent from browser network traffic | FND-03 | Requires inspecting live network responses | Open DevTools → Network; load dashboard; confirm no response body contains any key from `secrets.json` |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags (always `vitest run`, never `vitest` watch)
- [ ] Feedback latency < 15s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
