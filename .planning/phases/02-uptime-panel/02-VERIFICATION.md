---
phase: 02-uptime-panel
verified: 2026-06-16T16:30:00Z
status: human_needed
score: 5/5 must-haves verified
overrides_applied: 0
human_verification:
  - test: "With a real UptimeRobot API key in ~/.config/dailydash/secrets.json, start the server and open the dashboard. Confirm each monitor's UP/DOWN/PAUSED state matches what the UptimeRobot web UI shows."
    expected: "Every UptimeRobot monitor appears as a row in the MONITORS section, with a status dot and badge matching UptimeRobot (down monitors shown first, then paused, then up)."
    why_human: "Requires a live UptimeRobot account and cannot be verified against mocked data."
  - test: "With a real key, trigger a brief outage (pause a monitor) between two dashboard sessions. Close the dashboard, wait, re-open. Confirm the SINCE LAST OPEN section lists the event with duration."
    expected: "Digest shows the outage with its duration formatted as 'N min' or 'Nh Nm'. Clean session shows 'No outages since you last opened dailydash'."
    why_human: "Requires a real UptimeRobot account with a monitor that has recent log history. The digest algorithm is tested by unit tests; this verifies end-to-end live data flow."
  - test: "Simulate a backend failure (stop the Hono server) and observe the uptime panel."
    expected: "Panel shows the error block: AlertCircle icon, 'Could not load UPTIME', 'Check the backend is running, then retry.', and a 'Retry Connection' button. Other panels are unaffected."
    why_human: "Error state behavior in a real browser with a stopped backend cannot be asserted by automated tests."
  - test: "Click the refresh icon in the UPTIME panel header."
    expected: "The refresh icon enters a spin animation while the refetch is in progress, the caption updates to 'Updated just now' on completion, and the monitor list refreshes without a full page reload."
    why_human: "Animation, visual spin state, and caption live-update require human observation."
  - test: "Observe the caption row on the uptime panel after 1-2 minutes of the dashboard being open."
    expected: "Caption reads 'Updated 1m ago' or 'Updated 2m ago' (relative timestamp updates on each poll). Status dot color matches the most severe live monitor status: red (down), amber (paused), or green (all up)."
    why_human: "Live relative timestamp formatting and status dot color require visual inspection over time."
---

# Phase 2: Uptime Panel Verification Report

**Phase Goal:** The uptime panel is fully working end-to-end — every UptimeRobot monitor's live status is visible, the "since you last opened dailydash" down-event digest is displayed, and the full frontend-to-backend-to-external-API-to-cache-to-panel loop is proven.
**Verified:** 2026-06-16T16:30:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths

| #   | Truth | Status | Evidence |
| --- | ----- | ------ | -------- |
| 1   | User sees current up/down/paused state and name for every UptimeRobot monitor without refreshing the page | ✓ VERIFIED | `UptimePanel.tsx:314` calls `useUptime()` which polls every 60s (`refetchInterval: 60_000`). Monitor rows rendered at line 433 with status dot, name, and badge. `toDisplayStatus` maps all numeric codes correctly (unit tests pass). `sortMonitors` returns down→paused→up order. |
| 2   | User sees a digest of down/recovery events since they last opened dailydash, with durations; clean session reads "No outages since you last opened dailydash" | ✓ VERIFIED | `buildDigest()` in `server/providers/uptime.ts:99` computes digest from type=1 logs with `lastOpenedAt` window. `UptimePanel.tsx:378` renders exact locked string. `DigestEntryRow` formats with `formatDuration` + `formatRecoveryTime`. D-04 edge case (outage started before window) verified by unit test. CR-01 fix ensures digest is always recomputed per request from cached raw monitors. |
| 3   | Panel shows loading state, error state (with retry button) on API failure, and empty state if no monitors — without blocking other panels | ✓ VERIFIED | `UptimePanel.tsx:341` branches on `isLoading→UptimeSkeleton`, `isError\|\|resp?.error→ErrorBlock` with "Retry Connection" button, `configured===false→ConfigBlock`, `monitors.length===0→EmptyBlock`. PanelShell is never conditionally unmounted. DashboardGrid renders `<UptimePanel/>` in its own `PanelMotionWrapper`, independent of other panels. 8 component tests pass covering all states. |
| 4   | User sees a "last updated" relative timestamp and can trigger manual refresh without full page reload | ✓ VERIFIED | `PanelShell.tsx:170` renders `formatLastUpdated(lastFetchedAt ?? null)` in the caption row. `PanelShell.tsx:106` wires `onClick={onRefresh}`. `UptimePanel.tsx:337` passes `onRefresh={() => refetch()}`. `isFetching` drives RefreshIcon spin at `PanelShell.tsx:133`. UX-03 component test passes: clicking refresh button asserts `refetch()` was called. |
| 5   | Backend fetches all monitors in a single batched API call, caches 60s, so repeated polls never exceed UptimeRobot rate limit | ✓ VERIFIED | `UptimeProvider.getOrFetch()` at `uptime.ts:271` caches `cachedRawMonitors`+`cachedSortedMonitors` with a 60s TTL check. Route calls `getOrFetch(60_000)` — never `fetch()` directly. CR-01 fix: cache hit recomputes `buildDigest()` from cached raw monitors so digest is per-request-accurate without an extra API call. Cache TTL unit tests pass (two calls in 60s = one API call; advancing past 60s = second API call). |

**Score:** 5/5 truths verified

---

### Deferred Items

None — all must-have truths are verified in the current codebase.

---

### Required Artifacts

| Artifact | Expected | Status | Details |
| -------- | -------- | ------ | ------- |
| `server/providers/uptime.ts` | UptimeProvider + singleton + UptimeData/UptimeMonitor/DigestEntry types | ✓ VERIFIED | 293 lines. Exports `UptimeProvider`, `uptimeProvider`, `UptimeData`, `UptimeMonitor`, `DigestEntry`. Implements `PanelProvider<UptimeData>`. Contains `class UptimeProvider`, `buildDigest`, `toDisplayStatus`, `sortMonitors`. |
| `server/providers/uptime.test.ts` | Wave 0 provider tests for UP-01/UP-02/UP-03 | ✓ VERIFIED | 17 unit tests + CR-01 + 2 security tests = passes as part of 73-test suite. Covers all specified behaviors. |
| `server/routes/uptime.ts` | uptimeRoute Hono route returning PanelResponse<UptimeData> via getOrFetch(60_000) | ✓ VERIFIED | 33 lines. Exports `uptimeRoute`. Calls `uptimeProvider.getOrFetch(60_000, lastOpenedAt)`. Returns `PanelResponse<UptimeData>`. |
| `server/routes/uptime.test.ts` | Wave 0 integration tests for envelope + config state + secret leakage | ✓ VERIFIED | 9 tests pass: envelope shape, lastOpenedAt echo, invalid/missing param, no-key config state (configured:false), fetch rejection, non-ok HTTP, 2x leakage guards. |
| `server/app.ts` | app.route('/api', uptimeRoute) registration | ✓ VERIFIED | Line 15: `app.route('/api', uptimeRoute)` alongside existing loadRoute and statusRoute. |
| `client/src/lib/format.ts` | formatDuration, formatRecoveryTime, formatLastUpdated pure utilities | ✓ VERIFIED | 70 lines. Three named exports. No React/framework imports. 17 unit tests pass. |
| `client/src/lib/format.test.ts` | Wave 0 unit tests for UX-02 formatting | ✓ VERIFIED | 17 tests cover all locked UI-SPEC output strings. All pass. |
| `client/src/lib/api.ts` | fetchUptime() + useUptime() TanStack Query hook | ✓ VERIFIED | Exports `fetchUptime` and `useUptime`. `useUptime` uses `queryKey: ['uptime', lastOpenedAt]`, `refetchInterval: 60_000`, `staleTime: 55_000`. Reads `lastOpenedAt` from Zustand via `useUIStore`. |
| `client/src/components/panels/UptimePanel.tsx` | Two-section uptime panel consuming useUptime, rendering all 6 UI-SPEC states | ✓ VERIFIED | 448 lines (exceeds 80-line minimum). Exports `UptimePanel`. Renders all 6 states. CSS-variable-only styling. Accessibility roles present (`role="list"`, `aria-label` on monitor rows). |
| `client/src/components/panels/UptimePanel.test.tsx` | Wave 0 component tests: skeleton/error/config/empty/populated + refresh click | ✓ VERIFIED | 8 tests pass: isLoading skeleton, isError block, envelope error, configured===false ConfigBlock, empty state, clean-state digest, populated monitors, refresh click calls refetch(). |
| `client/src/components/panels/PanelShell.tsx` | Additive props onRefresh/isFetching/lastFetchedAt/statusDot (no breaking change) | ✓ VERIFIED | Props interface at lines 29-35: `isFetching?`, `onRefresh?`, `lastFetchedAt?`, `statusDot?` — all optional. `formatLastUpdated(lastFetchedAt)` drives caption. Status dot background: `var(--status-${statusDot ?? 'unknown'})`. |
| `client/src/components/layout/DashboardGrid.tsx` | Renders `<UptimePanel />` in the 'uptime' slot | ✓ VERIFIED | Line 98: `panel.id === 'uptime'` branch renders `<UptimePanel />` inside unchanged `PanelMotionWrapper`. All other panels keep generic `PanelShell+Skeleton` path. |

---

### Key Link Verification

| From | To | Via | Status | Details |
| ---- | -- | --- | ------ | ------- |
| `client/src/components/panels/UptimePanel.tsx` | `client/src/lib/api.ts (useUptime)` | `const { data: resp, isLoading, isFetching, isError, refetch } = useUptime()` | ✓ WIRED | Line 17 import, line 314 call. `refetch` is wired to `onRefresh` at line 337. |
| `client/src/components/panels/UptimePanel.tsx` | `client/src/lib/format.ts` | `formatDuration / formatRecoveryTime / formatLastUpdated` | ✓ WIRED | Line 19 import. `formatDuration` at lines 128/132, `formatRecoveryTime` at line 132, `formatLastUpdated` re-exported at line 448. PanelShell imports and uses `formatLastUpdated` directly at line 15/170. |
| `client/src/components/layout/DashboardGrid.tsx` | `client/src/components/panels/UptimePanel.tsx` | `<UptimePanel />` for panel.id === 'uptime' | ✓ WIRED | Line 25 import, line 101 render. |
| `client/src/lib/api.ts (useUptime)` | `/api/uptime` | `fetch('/api/uptime?lastOpenedAt=...') inside queryFn` | ✓ WIRED | `fetchUptime` at line 109 calls `/api/uptime${params}`. `useUptime` uses `fetchUptime` as `queryFn`. |
| `client/src/lib/api.ts (useUptime)` | `client/src/store/ui-state.ts (useUIStore)` | `useUIStore((s) => s.lastOpenedAt)` | ✓ WIRED | Line 17 import, line 126 selector call. |
| `server/routes/uptime.ts` | `server/providers/uptime.ts (uptimeProvider)` | `uptimeProvider.getOrFetch(60_000)` | ✓ WIRED | Line 4 import, line 24: `uptimeProvider.getOrFetch(60_000, lastOpenedAt)`. |
| `server/app.ts` | `server/routes/uptime.ts` | `app.route('/api', uptimeRoute)` | ✓ WIRED | Line 6 import, line 15 registration. |
| `server/providers/uptime.ts` | `server/config/loader.ts (loadSecrets)` | `loadSecrets()` inside `fetch()` | ✓ WIRED | Line 2 import, line 197 call. |

---

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
| -------- | ------------- | ------ | ------------------ | ------ |
| `UptimePanel.tsx` | `resp` (PanelResponse from `useUptime()`) | `useUptime()` → `fetchUptime()` → `GET /api/uptime` → `uptimeProvider.getOrFetch()` → UptimeRobot API POST `https://api.uptimerobot.com/v2/getMonitors` | Yes — POST with real API key, maps live monitor data, no static fallback for populated case | ✓ FLOWING |
| `UptimePanel.tsx` | `resp.data.digest` | `buildDigest(json.monitors, lastOpenedAt)` in `uptime.ts` — iterates real log arrays from API | Yes — processes type=1 logs from live API response | ✓ FLOWING |
| `PanelShell.tsx` | `formatLastUpdated(lastFetchedAt)` caption | `lastFetchedAt` set by `uptimeProvider.lastFetchedAt.toISOString()` on successful fetch | Yes — derived from real fetch timestamp | ✓ FLOWING |

---

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
| -------- | ------- | ------ | ------ |
| `npm test` full suite | `npm test` | 73/73 tests pass, 8 test files | ✓ PASS |
| TypeScript + Vite build | `npm run build` | tsc + vite build clean, 0 errors | ✓ PASS |
| CR-01 different-window digest test | included in `npm test` | `two getOrFetch calls with different lastOpenedAt within 60s TTL each get their own digest (API called only once)` — PASS | ✓ PASS |
| ConfigBlock reachability (CR-02) | included in `npm test` | `renders the config state when data.configured is false (no API key configured)` — PASS | ✓ PASS |

---

### Probe Execution

Step 7c: No probe scripts found in `scripts/*/tests/probe-*.sh`. Phase does not declare probes in PLAN frontmatter. SKIPPED.

---

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| ----------- | ----------- | ----------- | ------ | -------- |
| UP-01 | 02-02-PLAN, 02-05-PLAN | User sees current status (up/down/paused) and name for every UptimeRobot monitor | ✓ SATISFIED | `toDisplayStatus` maps all numeric codes. Monitor rows render `friendly_name` + status dot + badge. Sort order: down→paused→up. 4 provider tests + 2 component tests pass. |
| UP-02 | 02-02-PLAN, 02-05-PLAN | User sees "since you last opened dailydash" digest with down/recovery events and durations | ✓ SATISFIED | `buildDigest()` algorithm with `lastOpenedAt` window filter, D-04 ongoing-before-window edge case, most-recent-first sort. Clean-state copy "No outages since you last opened dailydash" exact string present. 5 provider tests + 1 component test pass. |
| UP-03 | 02-02-PLAN, 02-03-PLAN, 02-04-PLAN | Uptime data refreshes on open and via manual refresh, through a backend cache that respects UptimeRobot's rate limit | ✓ SATISFIED | `getOrFetch(60_000)` caches raw monitors for 60s. Route always calls `getOrFetch`, never `fetch()`. Client polls at 60s `refetchInterval` with 55s `staleTime`. Manual refresh via `refetch()` wired to header button. 3 cache unit tests pass. |
| UX-01 | 02-05-PLAN | Each panel independently shows loading, empty, and error states without blocking other panels | ✓ SATISFIED | UptimePanel has 6 independent states (Loading/Refresh/Error/Config/Empty/Populated). PanelShell never conditionally unmounted. DashboardGrid renders other panels independently. 5 state-branch component tests pass. |
| UX-02 | 02-01-PLAN, 02-05-PLAN | Each panel shows a "last updated" relative timestamp | ✓ SATISFIED | `formatLastUpdated` pure utility in `format.ts`. PanelShell caption row uses `formatLastUpdated(lastFetchedAt ?? null)`. 17 format tests pass including "Updated just now" and "Updated Nm ago" exact strings. |
| UX-03 | 02-04-PLAN, 02-05-PLAN | Each panel has a manual refresh control | ✓ SATISFIED | PanelShell refresh button wired to `onRefresh` prop. UptimePanel passes `onRefresh={() => refetch()}`. `isFetching` drives RefreshIcon spin animation. UX-03 component test asserts `refetch()` called on button click. |

All 6 requirement IDs accounted for. No orphaned requirements for Phase 2.

---

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| `client/src/components/panels/UptimePanel.tsx` | 392 | `key={i}` (array index as React key for digest entries) | ℹ️ Info | React reconciliation may misidentify rows when digest reorders between polls. Digest entries carry `sortKey`/`outageStartedAt` for stable keying. Not a correctness defect for Phase 2 — noted as IN-01 in code review. |
| `client/src/components/panels/UptimePanel.tsx` | 448 | `export { formatLastUpdated }` re-export of symbol already in `@/lib/format` | ℹ️ Info | Two import paths for same function, potential drift. No functional impact. Noted as IN-04 in code review. |
| `server/app.ts` | 11 | `cors({ origin: 'http://localhost:5173' })` hardcoded Vite dev port | ⚠️ Warning | CORS blocks browser requests if Vite port changes or app is served from built bundle on different port. Local-only tool — low impact for current use case. Noted as WR-06 in code review, deferred. |

No TBD, FIXME, or XXX markers found in any phase-2 key files. No unresolved debt markers.

Deferred code review items (not in scope for Phase 2 closure): WR-01 (lastFetchedAt coupling on transient errors), WR-04 (clock skew on isOngoing classification), WR-06 (CORS origin hardcoding), IN-01 (array index key), IN-02 (redundant cast), IN-03 (formatDuration floor behavior), IN-04 (re-export indirection). These are warnings/infos with no functional impact on phase success criteria.

---

### Human Verification Required

The automated layer proves the full frontend-to-backend-to-external-API-to-cache-to-panel code path exists and is wired correctly. The following require a real UptimeRobot account and a running dev server:

### 1. Live monitor status visible

**Test:** With a real UptimeRobot API key in `~/.config/dailydash/secrets.json`, start the server (`npm run dev`) and open the dashboard in a browser.
**Expected:** Every UptimeRobot monitor appears in the MONITORS section with the correct UP/DOWN/PAUSED status matching the UptimeRobot web UI. Down monitors appear first, then paused (dimmed), then up.
**Why human:** Requires a live UptimeRobot account. Cannot verify against mocked data.

### 2. Digest shows outages since last opened

**Test:** Close the dashboard, trigger or wait for a monitor event (pause/unpause a monitor to generate a log entry), then re-open the dashboard.
**Expected:** SINCE LAST OPEN section lists the event: recovered outage shows `{name} — down {duration}, recovered {time}`; ongoing outage shows `{name} — still down ({elapsed})`. A session with no events shows `No outages since you last opened dailydash`.
**Why human:** Requires real UptimeRobot log history and an actual `lastOpenedAt` from a prior session. Unit tests verify the algorithm; this verifies end-to-end live data.

### 3. Error state isolates from other panels

**Test:** Stop the Hono backend server while the dashboard is open, then wait for the next 60s auto-poll.
**Expected:** The UPTIME panel shows the error block (`AlertCircle`, "Could not load UPTIME", "Check the backend is running, then retry.", "Retry Connection" button). All other panels continue to render their content unaffected.
**Why human:** Browser network failure behavior requires live observation.

### 4. Manual refresh and caption timestamp

**Test:** Click the refresh icon in the UPTIME panel header.
**Expected:** RefreshIcon enters a spin animation during the refetch. Caption updates to "Updated just now" on completion. Monitor list refreshes without a full page reload.
**Why human:** Animation and live DOM updates require visual observation.

### 5. Status dot reflects most severe live status

**Test:** Observe the caption row status dot with monitors in various states.
**Expected:** Dot is red when any monitor is down; amber when none are down but some are paused; green when all are up.
**Why human:** Status token color rendering (`--status-down`, `--status-paused`, `--status-up` CSS variables) requires visual confirmation against a live monitor list.

---

### Gaps Summary

No gaps. All 5 must-have truths are VERIFIED, all 12 required artifacts exist with substantive content, all 8 key links are WIRED, data flows from UptimeRobot API through to rendered DOM, both critical code review findings (CR-01: stale digest, CR-02: unreachable ConfigBlock) are fixed and verified by tests, all 3 in-scope warnings (WR-02, WR-03, WR-05) are fixed. The full 73-test suite passes and `npm run build` produces a clean TypeScript + Vite build.

The `human_needed` status reflects 5 items requiring a real UptimeRobot account and running dev server — not any gap in the codebase.

---

_Verified: 2026-06-16T16:30:00Z_
_Verifier: Claude (gsd-verifier)_
