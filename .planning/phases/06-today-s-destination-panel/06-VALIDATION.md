---
phase: 6
slug: today-s-destination-panel
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-06-20
---

# Phase 6 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.
> Derived from `06-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 4.1.8 (established v1.0) |
| **Config file** | `vitest.config.ts` (root; `environmentMatchGlobs` routes server→node, client→jsdom) |
| **Quick run command** | `npx vitest run server/providers/destination.test.ts server/routes/destination.test.ts` |
| **Full suite command** | `npx vitest run` |
| **Estimated runtime** | ~5–10 seconds |

---

## Sampling Rate

- **After every task commit:** Run the quick command (provider + route destination tests)
- **After every plan wave:** Run `npx vitest run` (full suite — all existing + new green)
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** ~10 seconds

---

## Per-Task Verification Map

| Requirement | Behavior | Test Type | Automated Command | File Exists |
|-------------|----------|-----------|-------------------|-------------|
| TRV-01 | Provider parses city, country, hook from a real vault fixture | unit | `npx vitest run server/providers/destination.test.ts -t "parses city"` | ❌ W0 |
| TRV-01 | `GET /api/destination` returns PanelResponse envelope with data.city/country/hook | integration | `npx vitest run server/routes/destination.test.ts -t "envelope shape"` | ❌ W0 |
| TRV-02 | `imageAvailable: true` when `Attachments/<slug>-1.jpg` exists | unit | `npx vitest run server/providers/destination.test.ts -t "imageAvailable true"` | ❌ W0 |
| TRV-02 | `imageAvailable: false` when image absent; `GET /api/destination/image` returns 404 | integration | `npx vitest run server/routes/destination.test.ts -t "image 404"` | ❌ W0 |
| TRV-03 | `run-status.md` `destination:` field drives pick resolution | unit | `npx vitest run server/providers/destination.test.ts -t "run-status"` | ❌ W0 |
| TRV-03 | `Daily Picks.md` fallback when run-status missing | unit | `npx vitest run server/providers/destination.test.ts -t "daily picks fallback"` | ❌ W0 |
| TRV-04 | `data: null, error: null` when no note found (empty state) | integration | `npx vitest run server/routes/destination.test.ts -t "empty state"` | ❌ W0 |
| TRV-04 | `data: null, error: <message>` when vault dir throws on read | integration | `npx vitest run server/routes/destination.test.ts -t "error state"` | ❌ W0 |
| TRV-04 | Path-traversal attempt → 404 from image route (V4/V5 guard) | integration | `npx vitest run server/routes/destination.test.ts -t "path traversal"` | ❌ W0 |
| TRV-05 | `vaultPath` in config.json is used instead of default | unit | `npx vitest run server/providers/destination.test.ts -t "configurable vault"` | ❌ W0 |
| TRV-02 / TRV-04 | Panel renders postcard / text-only / empty / error / loading states | unit (jsdom) | `npx vitest run client/src/components/panels/TodaysDestinationPanel.test.tsx` | ❌ W0 |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `server/providers/destination.test.ts` — provider-level: city/country/hook parse, imageAvailable, run-status + Daily Picks resolution, configurable vaultPath (TRV-01/02/03/05)
- [ ] `server/routes/destination.test.ts` — route-level via `mkdtempSync` + two temp dirs (config + vault) + `DAILYDASH_CONFIG_DIR` + `vi.resetModules()` + dynamic import: envelope shape, image 200/404, empty + error degrade paths, **path-traversal guard** (TRV-01/02/04)
- [ ] `client/src/components/panels/TodaysDestinationPanel.test.tsx` — panel states: full-bleed postcard (data + image), text-only fallback (data, no image), empty "brewing", error, loading skeleton (TRV-02/04)
- [ ] No new vitest config — `environmentMatchGlobs` already routes `server/**` → node and `client/**` → jsdom

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Panel renders today's real pick against the live vault | TRV-01/03 | Requires the real Obsidian vault + the day's note; cannot assert an exact city in CI | Open the dashboard; confirm the panel shows the current `Destinations/<City>, <Country>.md` from `/Users/bentorio/Documents/ObsidianVault` with its hero image and hook |
| Hero image visual quality (scrim legibility over a real photo) | TRV-02 | Visual judgment of white-on-image contrast across varied photos | Open dashboard; confirm city/hook are legible over the gradient scrim for the current hero |

---

## Validation Sign-Off

- [ ] All tasks have automated verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter (set by plan-checker / planner once tasks map cleanly)

**Approval:** pending
