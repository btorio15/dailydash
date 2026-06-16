---
phase: 02-uptime-panel
fixed_at: 2026-06-16T16:23:00Z
review_path: .planning/phases/02-uptime-panel/02-REVIEW.md
iteration: 1
findings_in_scope: 5
fixed: 5
skipped: 0
status: all_fixed
---

# Phase 2: Code Review Fix Report

**Fixed at:** 2026-06-16T16:23:00Z
**Source review:** .planning/phases/02-uptime-panel/02-REVIEW.md
**Iteration:** 1

**Summary:**
- Findings in scope: 5 (CR-01, CR-02, WR-02, WR-03, WR-05)
- Fixed: 5
- Skipped: 0

## Fixed Issues

### CR-01: Digest served stale from cache when `lastOpenedAt` changes within 60s TTL

**Files modified:** `server/providers/uptime.ts`, `server/routes/uptime.ts`, `server/providers/uptime.test.ts`
**Commit:** 2e8b42e
**Applied fix:** ROBUST cache strategy: replaced the single `UptimeData` cache with two separate caches for raw UptimeRobot monitors and sorted monitors. `getOrFetch()` on a cache hit now recomputes `buildDigest()` from the cached raw monitors using the requested `lastOpenedAt`, guaranteeing the digest always reflects the correct window regardless of TTL. The 60s rate-limit safety is preserved — the UptimeRobot API is called at most once per 60s window. The `{ ...data, lastOpenedAt }` spread in the route was removed (provider now handles this correctly on every code path). Added a provider test proving that two `getOrFetch` calls with different `lastOpenedAt` values within the TTL return digests scoped to their respective windows, with the upstream API called only once.

### CR-02: "No API key configured" state unreachable

**Files modified:** `server/providers/uptime.ts`, `server/routes/uptime.ts`, `client/src/lib/api.ts`, `client/src/components/panels/UptimePanel.tsx`, `server/routes/uptime.test.ts`, `client/src/components/panels/UptimePanel.test.tsx`
**Commit:** f839188
**Applied fix:** Added `configured: boolean` discriminator to the server `UptimeData` interface and the client `UptimeData` type in `client/src/lib/api.ts`. The no-key sentinel now returns `configured: false`; real API responses return `configured: true`. `UptimePanel.tsx` state machine updated so State 4 (ConfigBlock) triggers on `resp.data.configured === false` — which is reachable — rather than the previously unreachable `resp.data == null` branch. State 5 (EmptyBlock) triggers on `resp.data == null || resp.data.monitors.length === 0` with `configured !== false`. Tests updated to pass the new discriminator field and assert each state renders correctly.

### WR-02: `hasData` masks the no-key/empty case

**Files modified:** `client/src/components/panels/UptimePanel.tsx` (included in CR-02 commit)
**Commit:** f839188
**Applied fix:** Resolved together with CR-02. `hasData` now uses `resp.data.monitors.length > 0` as its populated check instead of the overloaded `(monitors.length > 0 || resp.lastFetchedAt != null)`. The opacity fade during background refetch (`contentOpacity`) now only activates when content is genuinely populated.

### WR-03: Ongoing-outage `elapsedSeconds` can go negative under clock skew

**Files modified:** `server/providers/uptime.ts` (included in CR-01 commit)
**Commit:** 2e8b42e
**Applied fix:** Clamped `elapsedSeconds` with `Math.max(0, now - log.datetime)` at both sites in `buildDigest` where ongoing entries are pushed: the in-window path (line ~126) and the D-04 pre-window path (line ~157). Prevents negative elapsed times if UptimeRobot returns a future-stamped event or if the local clock is behind.

### WR-05: Unguarded `JSON.parse` of config/secrets crashes the request

**Files modified:** `server/config/loader.ts`
**Commit:** 9bdc2f2
**Applied fix:** Wrapped `JSON.parse(readFileSync(filePath, 'utf-8'))` in a try/catch inside `readJsonFile()`. On `SyntaxError` (or any parse failure), returns `defaults` — the same value returned when the file does not exist. The no-file path (write defaults, return defaults) is unchanged. This prevents a hand-edited `secrets.json` with invalid JSON from surfacing a raw `SyntaxError` message to the browser during the first-run onboarding flow.

## Skipped Issues

None — all 5 in-scope findings were fixed.

---

**Verification results:**
- TypeScript build: `tsc -p server/tsconfig.json` — PASS (no errors)
- TypeScript build: `tsc -p client/tsconfig.json` — PASS (no errors)
- Vite build: `vite build --config client/vite.config.ts` — PASS
- Test suite: 73 tests passed (72 pre-existing + 1 new CR-01 cache test)
- Deferred (not touched): WR-01, WR-04, WR-06, IN-01, IN-02, IN-03, IN-04

---

_Fixed: 2026-06-16T16:23:00Z_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
