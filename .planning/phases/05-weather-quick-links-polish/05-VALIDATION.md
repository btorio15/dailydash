---
phase: 5
slug: weather-quick-links-polish
status: approved
nyquist_compliant: true
wave_0_complete: false
created: 2026-06-17
approved: 2026-06-17
---

# Phase 5 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 3.x + @testing-library/react (jsdom for client, node for server via `environmentMatchGlobs`) |
| **Config file** | `vitest.config.ts` (project root — already configured, includes Radix `dedupe` list) |
| **Quick run command** | `npx vitest run server/providers/weather.test.ts server/routes/weather.test.ts server/routes/config.test.ts server/config/schemas.test.ts client/src/components/panels/WeatherPanel.test.tsx client/src/components/panels/QuickLinksPanel.test.tsx` |
| **Full suite command** | `npx vitest run` |
| **Estimated runtime** | ~25 seconds (full suite ~40s; 249 existing tests green pre-phase) |

---

## Sampling Rate

- **After every task commit:** Run the **Quick run command** above (scoped to Phase 5 test files).
- **After every plan wave:** Run the **Full suite command** (`npx vitest run`) — must stay green (no regressions in the 249 existing tests).
- **Before `/gsd:verify-work`:** Full suite must be green.
- **Max feedback latency:** 40 seconds.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 05-01-01 | 01 | 1 | WX-01, WX-02 | T-05-01, T-05-04 | ip-api.com called server-side only (HTTP-only); only `status/lat/lon/timezone` parsed from geo response (no SSRF path use) | unit (Wave 0 RED then GREEN) | `npx vitest run server/providers/weather.test.ts` | ❌ W0 | ⬜ pending |
| 05-01-02 | 01 | 1 | WX-01, WX-02 | T-05-02 | `GET /api/weather` returns PanelResponse envelope; never exposes secrets; error string only | unit | `npx vitest run server/routes/weather.test.ts` | ❌ W0 | ⬜ pending |
| 05-01-03 | 01 | 1 | WX-01, WX-02 | — | Error state + Retry on fetch failure (D-05, no hardcoded-city fallback) | unit (Wave 0 RED then GREEN) | `npx vitest run client/src/components/panels/WeatherPanel.test.tsx` | ❌ W0 | ⬜ pending |
| 05-02-01 | 02 | 2 | QL-01 | T-05-03 | Zod `url` relaxed to non-empty; rejects empty string; `loadConfig().parse()` still throws on schema violation | unit (extend schemas.test) | `npx vitest run server/config/schemas.test.ts` | ❌ W0 | ⬜ pending |
| 05-02-02 | 02 | 2 | QL-01 | T-05-05 | `GET /api/config` returns ONLY `{ quickLinks, location }` — asserts NO `uptimeRobotApiKey`/`anthropicApiKey`/`googleRefreshToken`/`googleClientSecret` keys present | unit (route.fetch) | `npx vitest run server/routes/config.test.ts` | ❌ W0 | ⬜ pending |
| 05-02-03 | 02 | 2 | QL-01 | T-05-06, T-05-07 | http(s) → `target="_blank" rel="noopener noreferrer"`; app-scheme → no target; favicon uses `new URL(url).hostname` only (never raw url in img src); empty state hint (D-13) | unit (vi.mock useConfig) | `npx vitest run client/src/components/panels/QuickLinksPanel.test.tsx` | ❌ W0 | ⬜ pending |
| 05-03-01 | 03 | 3 | WX-01, WX-02, QL-01 | — | Full suite green; both panels in DashboardGrid; no token-leak regression | full suite | `npx vitest run` | ✅ (after waves 1-2) | ⬜ pending |
| 05-03-02 | 03 | 3 | WX-01, WX-02, QL-01 | — | Playwright MCP UAT: all 7 panels render; SC1/SC2/SC3 verified visually | manual (Playwright MCP + human sign-off) | Playwright MCP accessibility snapshot + screenshot | N/A | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Wave 0 test scaffolds are created as the FIRST task in each plan (RED tests before implementation):

- [ ] `server/providers/weather.test.ts` — WeatherProvider.fetch() calls ip-api then open-meteo; config lat/lng override (D-04); getOrFetch TTL cache; geo-fail throws (WX-01, WX-02)
- [ ] `server/routes/weather.test.ts` — `GET /api/weather` returns PanelResponse envelope; error path sets `error` string (WX-01, WX-02)
- [ ] `client/src/components/panels/WeatherPanel.test.tsx` — current temp + condition + hi/lo render; loading skeleton; error state + Retry (WX-01, WX-02)
- [ ] `server/config/schemas.test.ts` — accepts `spotify://`; rejects `""` (D-10) — NEW file (schemas.ts had no test file)
- [ ] `server/routes/config.test.ts` — `GET /api/config` returns `quickLinks`+`location`, asserts NO secret keys (QL-01)
- [ ] `client/src/components/panels/QuickLinksPanel.test.tsx` — tiles render; empty-state hint (D-13); http(s) target=_blank; app-scheme no target (QL-01)

Existing test infrastructure (vitest, @testing-library/react, jsdom/node `environmentMatchGlobs`, `vi.mock`/`vi.spyOn` patterns, Radix `dedupe` list) is fully in place — all Wave 0 gaps are new test files, no framework setup needed. No new Radix package is installed (Tooltip already present), so no `dedupe` list change is needed.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| App-scheme link actually launches native app (Spotify/Steam/Discord/Obsidian) | QL-01 (D-09, D-11) | Triggers macOS protocol handler — cannot be asserted in jsdom; depends on installed apps | In a real browser, click each app tile; confirm the app launches and no blank tab opens (Pitfall 6). Verify exact launch URI per D-11 (A1: `spotify://` may need `spotify:`). |
| Favicon visual fidelity for web tiles | QL-01 (D-07) | Google S2 favicon image loads from external CDN; visual correctness is subjective | In a real browser, confirm Gmail/YouTube/GitHub/Cloudflare tiles show recognizable favicons (not gray globes). |
| 7-panel cohesive layout reads as one polished product | SC3 (D-14) | Aesthetic cohesion is a human judgment | Playwright MCP screenshot in both light and dark mode; human reviewer confirms tokens/spacing/stagger match the other 5 panels. |
| Weather auto-detected location is correct for the user | WX-01 (D-04) | Depends on the runner's outbound IP / config override | In a real browser, confirm the displayed conditions match the user's actual location (or config.location override). |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify (Plan 03 UAT is the only manual task and is preceded by a full-suite gate)
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags (all commands use `vitest run`)
- [x] Feedback latency < 40s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-06-17
