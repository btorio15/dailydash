---
phase: 06-today-s-destination-panel
verified: 2026-06-20T16:30:00Z
status: human_needed
score: 5/5 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Open the live dashboard and confirm the TODAY'S DESTINATION panel renders the real vault pick (expected: Valletta, Malta or today's actual note) with city, country, and hook text visible over the hero image."
    expected: "Panel shows today's pick: city + country in the header overlay, and the one-line hook legible beneath it over the bottom gradient scrim. The panel occupies the tall hero slot in column 3 (between Weather and QuickLinks)."
    why_human: "Requires the live Obsidian vault at ~/Documents/ObsidianVault and the real hero image; cannot assert exact city in automated tests."
  - test: "Verify hero image scrim legibility: open the dashboard and check that city/hook text over the hero photo is readable (adequate contrast) across the gradient scrim."
    expected: "White city text and near-white hook text are comfortably legible over the bottom dark gradient scrim on the actual Valletta, Malta photo."
    why_human: "Visual judgment of contrast cannot be verified programmatically; depends on the specific photo content and ambient light."
---

# Phase 6: Today's Destination Panel — Verification Report

**Phase Goal:** Users can see today's travel destination — city, country, and the agent-written hook — in a polished panel on the dashboard, backed by a vault-reading BFF route and a served hero image.
**Verified:** 2026-06-20T16:30:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths (ROADMAP Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | User sees a "Today's Destination" card showing the day's city, country, and hook — resolved live from `_meta/run-status.md` in the Obsidian vault | VERIFIED | `TodaysDestinationPanel.tsx` renders `destination.city`, `destination.country`, `destination.hook` from `useDestination()` hook. Provider resolves pick from `_meta/run-status.md` (`parseRunStatus`, line 62 of `destination.ts`). Route test confirms `data.city === 'Valletta'` and `data.hook` contains the blockquote text. |
| 2 | The card displays the hero image via BFF (`Attachments/<slug>-1.jpg`); if the image file does not exist yet, the card degrades gracefully to a text-only layout without visual breakage | VERIFIED | Image served at `GET /api/destination/image` (route line 46–73). `HeroImageLayout` renders `<img src="/api/destination/image">` when `destination.imageAvailable === true`. `TextOnlyLayout` renders city/hook without any `<img>` when `imageAvailable === false`. Route test confirms 200 + `image/jpeg` when file exists and 404 when absent. Panel test confirms `container.querySelector('img') === null` in text-only state. |
| 3 | Opening the dashboard on a new day always shows that day's pick — the panel refreshes on the normal polling cycle and never shows yesterday's destination after midnight | VERIFIED | `useDestination()` (api.ts line 790–797): `refetchInterval: 60_000`, `staleTime: 0`. Provider's `getOrFetch(0)` always calls `fetch()` (no in-memory cache). Resolution reads `_meta/run-status.md` freshly on every poll — no date comparison or staleness tracking code present (correctly absent per D-05). |
| 4 | When the vault is unreachable / agent has not run / destination note is missing, the panel shows a clear, non-breaking empty/error state that does not affect any other panel | VERIFIED | Provider never throws — all `readFileSync` calls are wrapped in try/catch returning null (degrade-don't-crash D-09/D-10). Route wraps provider call in try/catch and sets `response.error` on throw. Panel renders `EmptyBlock` ("Today's pick is brewing") when `data === null && !error`, and `ErrorBlock` when `isError || resp.error`. `PanelShell` is never conditionally unmounted. Route test confirms `{data: null, error: null}` on empty vault and no path/stack leaked in error body. `safeAttachmentPath` returns null (not throws) for traversal attempts. |
| 5 | The vault path is read from local config — changing the config value immediately reroutes the BFF without a code change | VERIFIED | `AppConfigSchema` (schemas.ts line 36): `vaultPath: z.string().min(1).optional()`. Provider (destination.ts line 193): `const vaultPath = config.vaultPath ?? DEFAULT_VAULT_PATH` where `DEFAULT_VAULT_PATH = join(homedir(), 'Documents', 'ObsidianVault')`. Image route (destination.ts route line 49): same pattern. Provider test "TRV-05" writes a temp vault, sets `config.json { vaultPath: tempVaultDir }` via `DAILYDASH_CONFIG_DIR`, and asserts provider returns data from that temp vault — not the system default. |

**Score:** 5/5 truths verified

---

## Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `server/providers/destination.ts` | DestinationProvider, parsers, safeAttachmentPath guard, DestinationData type | VERIFIED | 251 lines; exports `DestinationData`, `parseRunStatus`, `parseTopDailyPick`, `parseDestinationNote`, `slugify`, `safeAttachmentPath`, `DestinationProvider`, `destinationProvider` singleton |
| `server/routes/destination.ts` | GET /api/destination + GET /api/destination/image with path guard | VERIFIED | 73 lines; both routes defined on `destinationRoute`; imports and re-exports `safeAttachmentPath`; `mimeForExt` handles jpg/png/webp |
| `server/providers/destination.test.ts` | 8 unit tests for TRV-01/02/03/04/05 | VERIFIED | 8 tests, all passing (verbose output confirmed) |
| `server/routes/destination.test.ts` | 9 integration tests for route layer | VERIFIED | 9 tests, all passing; covers envelope shape, image 200/404, empty state, error state (no path leak), `safeAttachmentPath` unit assertions |
| `client/src/lib/api.ts` | DestinationData, DestinationPanelResponse, fetchDestination, useDestination | VERIFIED | Lines 750–797; all four exports present; `refetchInterval: 60_000`, `staleTime: 0` |
| `client/src/components/panels/TodaysDestinationPanel.tsx` | 6-state panel: loading, refresh, error, empty, hero, text-only | VERIFIED | 370 lines; all 6 states implemented as distinct sub-components or inline branches; no stubs |
| `client/src/components/panels/TodaysDestinationPanel.test.tsx` | 6 jsdom tests covering all states | VERIFIED | 6 tests, all passing |
| `client/src/components/panels/panel-registry.ts` | destination entry with MapPin icon, staggerIndex 6 | VERIFIED | Line 72–78; `id: 'destination'`, `label: "TODAY'S DESTINATION"`, `icon: 'MapPin'`, `staggerIndex: 6`; 8 total entries |
| `client/src/components/layout/DashboardGrid.tsx` | TodaysDestinationPanel imported + placed in col 3 with `flex: '2 1 0'`; Agents moved to col 1 | VERIFIED | Line 29: import; line 42: `destination: <TodaysDestinationPanel />`; COLUMNS line 68: `{ id: 'destination', flex: '2 1 0' }` in col 3 between weather and quicklinks; Agents in col 1 line 59 |
| `server/config/schemas.ts` | `vaultPath: z.string().min(1).optional()` in AppConfigSchema | VERIFIED | Line 36; JSDoc present explaining default |
| `server/app.ts` | `destinationRoute` mounted at `/api` | VERIFIED | Line 9: import; line 29: `app.route('/api', destinationRoute)` |

---

## Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `TodaysDestinationPanel.tsx` | `GET /api/destination` | `useDestination()` → `fetchDestination()` → `fetch('/api/destination')` | WIRED | `api.ts` line 775 calls `/api/destination`; component line 321 calls `useDestination()` |
| `GET /api/destination` | `DestinationProvider.fetch()` | `destinationProvider.getOrFetch(0)` in route | WIRED | Route line 34 calls `getOrFetch(0)` on the singleton; result placed in `response.data` and returned |
| `DestinationProvider.fetch()` | Vault filesystem | `readFileSync` after `existsSync` guard | WIRED | Provider reads `_meta/run-status.md`, `Maps/Daily Picks.md`, `Destinations/<name>.md`, probes `Attachments/<slug>-1.jpg` |
| `GET /api/destination/image` | Vault `Attachments/<slug>-1.jpg` | `safeAttachmentPath` + `readFileSync` | WIRED | Route line 57 calls `safeAttachmentPath`; line 60 reads the resolved file; returns `Buffer` with `Content-Type` |
| `TodaysDestinationPanel` | `GET /api/destination/image` | `<img src="/api/destination/image">` in `HeroImageLayout` | WIRED | Component line 159; only rendered when `destination.imageAvailable === true` |
| `vaultPath` config | `DestinationProvider` | `loadConfig().vaultPath ?? DEFAULT_VAULT_PATH` | WIRED | Provider line 193; image route line 49 — both read config on each request |
| `COLUMNS` in `DashboardGrid.tsx` | `TodaysDestinationPanel` | `PANEL_COMPONENTS['destination']` | WIRED | Line 42: component registered; line 69: `{ id: 'destination', flex: '2 1 0' }` in col 3 |

---

## Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|--------------|--------|--------------------|--------|
| `TodaysDestinationPanel.tsx` | `resp` (`DestinationPanelResponse`) | `useDestination()` → `fetchDestination()` → `GET /api/destination` → `destinationProvider.fetch()` → vault filesystem | Yes — provider reads real files; `parseRunStatus`/`parseDestinationNote` extract live data from vault files | FLOWING |
| `HeroImageLayout` | `<img src="/api/destination/image">` | `GET /api/destination/image` → `safeAttachmentPath` → `readFileSync(safePath)` | Yes — image bytes served directly from `Attachments/<slug>-1.jpg` in the vault | FLOWING |

---

## Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Full vitest suite green | `npx vitest run` | 342/342 passed (34 files) | PASS |
| Phase 6 provider tests | `npx vitest run server/providers/destination.test.ts` | 8/8 passed | PASS |
| Phase 6 route tests | `npx vitest run server/routes/destination.test.ts` | 9/9 passed | PASS |
| Phase 6 panel tests | `npx vitest run client/src/components/panels/TodaysDestinationPanel.test.tsx` | 6/6 passed | PASS |

---

## Path-Traversal Guard Verification

The two-layer guard in `safeAttachmentPath` (destination.ts lines 37–49):

- **Layer 1 (regex allowlist):** `/^[a-z0-9-]+-\d+\.(jpg|jpeg|png|webp)$/i` — rejects `../secrets.json`, `../../etc/passwd`, and any non-image filename before any filesystem access.
- **Layer 2 (containment):** `resolve(join(attachmentsDir, filename)).startsWith(attachmentsDir + sep)` — even if regex passes, the resolved absolute path must stay strictly inside the Attachments directory; uses `sep` from `node:path` (not a hardcoded `/`), ensuring boundary safety including edge cases like directory name prefix collisions.

Route test at lines 236–261 directly asserts:
- `safeAttachmentPath('/tmp/Attachments', 'valletta-malta-1.jpg')` returns non-null (valid slug allowed).
- `safeAttachmentPath('/tmp/Attachments', '../secrets.json')` returns null (traversal blocked at Layer 1).
- `GET /api/destination/image` returns 404 when no vault data available.

Both layers verified by passing tests.

---

## Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|---------|
| TRV-01 | 06-01, 06-02, 06-03 | User sees city, country, and hook | SATISFIED | Provider parses all three fields; panel renders them; route test asserts `data.city === 'Valletta'` and hook content |
| TRV-02 | 06-01, 06-02 | Hero image via BFF; graceful text-only fallback | SATISFIED | Image route serves `Attachments/<slug>-1.jpg`; `HeroImageLayout` vs `TextOnlyLayout` branch on `imageAvailable`; panel test asserts `querySelector('img') === null` in text-only state |
| TRV-03 | 06-01, 06-02 | Reflects current day's pick; refreshes on polling cycle | SATISFIED | `staleTime: 0`, `refetchInterval: 60_000`, `getOrFetch(0)` (no cache); `run-status.md` → `Daily Picks.md` fallback resolution chain |
| TRV-04 | 06-01, 06-02 | Non-breaking empty/error state when vault unreachable or agent not yet run | SATISFIED | Degrade-don't-crash in provider (8 `return null` degrade points); `EmptyBlock`/"Today's pick is brewing" on `data === null && !error`; `ErrorBlock` on query error or envelope error; `PanelShell` never unmounted; route test asserts no path leak |
| TRV-05 | 06-01 | Vault path configurable via local config | SATISFIED | `vaultPath: z.string().min(1).optional()` in `AppConfigSchema`; provider and image route both read `loadConfig().vaultPath ?? DEFAULT_VAULT_PATH`; TRV-05 unit test exercises override via `DAILYDASH_CONFIG_DIR` |

---

## Locked Decisions Compliance (D-01 to D-10)

| Decision | Verified | Evidence |
|----------|----------|---------|
| D-01/D-02: Full-bleed postcard with gradient scrims, white city text, hook overlay | Yes | `HeroImageLayout` (panel.tsx lines 145–257): top scrim `oklch(0 0 0 / 0.55)`, bottom scrim `oklch(0.08 0.01 264 / 0.92)`, city `#ffffff`, hook `oklch(0.95 0 0 / 0.9)` |
| D-03: Tall hero tile via flex weight, not CSS grid row-span | Yes | COLUMNS entry: `{ id: 'destination', flex: '2 1 0' }` in flex column |
| D-04: Locked placement — Destination in col 3 below Weather, Agents moved to col 1 | Yes | DashboardGrid.tsx: col 1 contains uptime→notes→agents; col 3 contains weather→destination→quicklinks |
| D-05: No date/staleness badge — always show newest available | Yes | No staleness badge code present anywhere in Phase 6 files; deferred check confirms absence |
| D-06: Image served through BFF; path-traversal guard required | Yes | `GET /api/destination/image` route with two-layer `safeAttachmentPath` guard |
| D-07: Graceful text-only degradation when image file absent | Yes | `TextOnlyLayout` branch; panel test asserts no `<img>` in text-only state |
| D-08: "Today's pick is brewing" empty state | Yes | `EmptyBlock` component (panel.tsx lines 85–131): exact copy matches D-08 intent |
| D-09/D-10: Degrade-don't-crash; no other panel affected | Yes | All file reads in try/catch returning null; PanelShell never conditionally unmounted |
| D-10: Hand-rolled YAML frontmatter parser — no gray-matter/js-yaml | Yes | `parseDestinationNote` in destination.ts lines 88–136; `git diff package.json` shows zero new deps |

---

## Deferred Ideas Absent from Code

Checked and confirmed absent:
- `obsidian://` click-through (TRV-F1) — no `obsidian://` URL in any Phase 6 file
- Staleness badge — no badge, no date comparison, no `stale` variable in panel
- Photo gallery (`-2.jpg`, etc.) — no multi-image logic; only `-1.jpg` probed

---

## Anti-Patterns Found

No blockers, warnings, or debt markers found:
- Zero `TBD`, `FIXME`, or `XXX` markers in any of the 7 Phase 6 implementation files.
- No placeholder copy in the panel (all six state messages are final production text).
- `return null` instances in the provider are all valid degrade-not-crash patterns, not stubs — each has a comment explaining the degrade intent and is covered by tests.

---

## Human Verification Required

### 1. Real vault panel render

**Test:** Open the dashboard at `http://localhost:3000`. Observe the TODAY'S DESTINATION panel in column 3 (between Weather and QuickLinks).
**Expected:** Panel shows today's pick from `/Users/bentorio/Documents/ObsidianVault/_meta/run-status.md` — city name and country bold-white at the bottom of the hero photo, one-line hook beneath it. If the vault agent has already run today, the current pick is Valletta, Malta with its Baroque grandeur hook. If not yet run, the "Today's pick is brewing" empty state appears.
**Why human:** Requires the live Obsidian vault and today's actual destination note; cannot assert exact city in CI.

### 2. Hero image scrim legibility

**Test:** With a real vault pick loaded that has a hero image, inspect whether city and hook text are readable over the gradient scrim on the actual photo.
**Expected:** White bold city text and near-white hook text are comfortably legible over the `oklch(0.08 0.01 264 / 0.92)` bottom scrim even on varied photo compositions.
**Why human:** Visual contrast judgment depends on the specific photo content; cannot be verified with grep or automated pixel comparison.

---

## ROADMAP Tracking Note

ROADMAP.md shows `06-03-PLAN.md` with an unchecked checkbox (`- [ ]`), but commits `829fff7` and `1717352` confirm the plan was fully executed and committed. The ROADMAP checkbox was not updated after plan 03 completed. This is a documentation staleness issue — the code, tests, and build are all complete — not a gap in implementation.

---

## Gaps Summary

No implementation gaps. All 5 ROADMAP success criteria are met, all 5 TRV requirements are satisfied, all 10 locked decisions are honored, and all 23 Phase 6 tests pass within the green 342/342 full suite.

The `human_needed` status reflects two items that cannot be verified programmatically: visual confirmation of the panel rendering against the live vault, and legibility of hero text over the image scrim. These are quality confirmation checks, not blocker gaps — all wiring and logic are verified in code.

---

_Verified: 2026-06-20T16:30:00Z_
_Verifier: Claude (gsd-verifier)_
