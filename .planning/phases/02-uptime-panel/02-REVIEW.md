---
phase: 02-uptime-panel
reviewed: 2026-06-16T00:00:00Z
depth: standard
files_reviewed: 8
files_reviewed_list:
  - client/src/components/layout/DashboardGrid.tsx
  - client/src/components/panels/PanelShell.tsx
  - client/src/components/panels/UptimePanel.tsx
  - client/src/lib/api.ts
  - client/src/lib/format.ts
  - server/app.ts
  - server/providers/uptime.ts
  - server/routes/uptime.ts
findings:
  critical: 2
  warning: 6
  info: 4
  total: 12
status: issues_found
---

# Phase 2: Code Review Report

**Reviewed:** 2026-06-16T00:00:00Z
**Depth:** standard
**Files Reviewed:** 8
**Status:** issues_found

## Summary

Reviewed the Phase 2 uptime panel: server provider (`uptime.ts`), route (`uptime.ts`),
client hook/types (`api.ts`), formatting (`format.ts`), and the panel/shell/grid UI.

API-key hygiene is genuinely solid — the key is only placed in the POST body to
UptimeRobot, error strings use only HTTP status codes or the API's own error message,
and the inbound logger middleware never sees the key. No key leakage found.

However, two correctness defects undermine the two highest-priority concerns called out
for this review:

1. **The since-last-opened digest is served stale from cache when `lastOpenedAt`
   changes within the 60s TTL** — the cache is keyed on time only, and the route
   patches `lastOpenedAt` onto a digest computed against the *previous* window.
2. **The "no API key configured" state is unreachable** — the no-key sentinel
   collides with the zero-monitors path, so a freshly-installed user sees
   "No monitors found" instead of the config prompt. The entire `ConfigBlock` is dead.

The remaining warnings concern cache/lastFetchedAt coupling, the empty-state sentinel
ambiguity, ongoing-outage clock-skew, and a couple of robustness gaps.

## Critical Issues

### CR-01: Digest served stale from cache when `lastOpenedAt` changes within the 60s TTL

**File:** `server/providers/uptime.ts:255-265`, `server/routes/uptime.ts:21-23`
**Issue:**
`getOrFetch(maxAgeMs, lastOpenedAt)` returns `this.cache` whenever the cache is
younger than `maxAgeMs` — **the cached `lastOpenedAt` is never compared**. The cached
`UptimeData` carries a `digest` array that was computed in `buildDigest(...)` against
whatever `lastOpenedAt` was supplied on the fetch that populated the cache.

The route then does:
```ts
response.data = { ...data, lastOpenedAt }
```
This overwrites only the scalar `lastOpenedAt` field but leaves `data.digest` untouched.
So when a second request arrives within 60s with a *different* `lastOpenedAt` (e.g. a
new session re-keys the TanStack Query cache, or two browser tabs are open), the response
contains a digest filtered against the **old** window while echoing the **new**
`lastOpenedAt`. The "what happened since you last opened it" digest — the stated core
value of the product — is silently wrong.

Concretely: first load with `lastOpenedAt = T0` caches a digest of outages since T0.
A reload 10s later with `lastOpenedAt = T1` returns that same T0 digest (may include
outages the user already saw, or omit nothing but mislabel the window), while the UI
believes it reflects T1.

**Fix:** Key the cache freshness check on `lastOpenedAt` as well, or store the digest's
window alongside the cache and recompute the digest on mismatch:
```ts
private cache: UptimeData | null = null
private cacheLastOpenedAt: string | null = null

async getOrFetch(maxAgeMs: number, lastOpenedAt: string | null = null): Promise<UptimeData> {
  const now = Date.now()
  if (
    this.cache !== null &&
    this.lastFetchedAt !== null &&
    this.cacheLastOpenedAt === lastOpenedAt &&        // <-- window must match
    now - this.lastFetchedAt.getTime() < maxAgeMs
  ) {
    return this.cache
  }
  return this.fetch(lastOpenedAt)
}
```
And in `fetch()` set `this.cacheLastOpenedAt = lastOpenedAt` next to `this.cache = result`.
Alternatively, cache only the raw `json.monitors` and always recompute `buildDigest`
per request so the digest can never desync from the requested window.

### CR-02: "No API key configured" state is unreachable — no-key users see "No monitors found"

**File:** `server/providers/uptime.ts:190-193`, `client/src/components/panels/UptimePanel.tsx:354-359`
**Issue:**
When no key is configured, `fetch()` returns the sentinel
`{ monitors: [], digest: [], lastOpenedAt: null }` — a **non-null** object. The route
assigns this to `response.data`, so `response.data` is never `null` on a successful
response.

The client decides State 4 (ConfigBlock / "No API key configured") via:
```ts
resp?.data == null ? <ConfigBlock /> : ...
```
This branch is unreachable: a successful no-key response has `data != null`. Control
falls through to:
```ts
resp.data.monitors.length === 0 ? <EmptyBlock /> : ...
```
so a brand-new install with no key renders "No monitors found" with the guidance to add
monitors in UptimeRobot — instead of "No API key configured / add your key to
`~/.config/dailydash/secrets.json`". The entire `ConfigBlock` component (lines 221-268)
is dead code, and the first-run onboarding path is broken.

**Fix:** Distinguish the no-key sentinel from a valid-but-empty account. Either return
`null` data for the no-key case and have the route propagate it (so `resp.data == null`
becomes true), e.g. add an explicit flag to the envelope:
```ts
// provider: throw or return a discriminable signal
if (!secrets.uptimeRobotApiKey) {
  return { monitors: [], digest: [], lastOpenedAt: null, configured: false }
}
```
or have the route detect the missing key and set `response.data = null`. Whatever the
mechanism, the client must be able to tell "key missing" from "key valid, zero monitors".
Add a test asserting ConfigBlock renders when no key is present.

## Warnings

### WR-01: `lastFetchedAt` is read after `getOrFetch` returns cached data, so the timestamp is fresh but the data isn't (and vice versa)

**File:** `server/routes/uptime.ts:24`, `server/providers/uptime.ts:242`
**Issue:**
`response.lastFetchedAt = uptimeProvider.lastFetchedAt?.toISOString()` reads the
provider's last *fetch* time. On a cache hit this correctly reflects when the cached data
was fetched — good. But `lastFetchedAt` is only updated on a *successful* `fetch()`
(line 242). If `fetch()` throws (rate limit, HTTP error) after a prior success, the route
catch block sets `response.error` but `lastFetchedAt` still points at the last good fetch,
while `response.data` is `null`. The client then shows an error block but the caption
("Updated Nm ago") is suppressed because `data` is null — acceptable, but the coupling is
fragile. Confirm the intended UX: on a transient error after a good fetch, should the
panel keep showing the last-good data? Currently it discards it (data=null on error).
**Fix:** Consider returning the last cached data alongside the error on transient
failures so the panel degrades gracefully rather than dropping to the error state.

### WR-02: Empty-state sentinel `lastOpenedAt: null` is overwritten, masking the no-key case in `hasData`

**File:** `client/src/components/panels/UptimePanel.tsx:324`
**Issue:**
```ts
const hasData = !isLoading && resp?.data != null &&
  (resp.data.monitors.length > 0 || resp.lastFetchedAt != null)
```
Because the route always echoes the request `lastOpenedAt` over the sentinel's null
(CR-02 root cause) and `resp.lastFetchedAt` is set whenever any fetch ever succeeded,
`hasData` becomes true for the no-key/empty case too. This drives `contentOpacity` to 0.6
during background refetch even when there is nothing meaningful to dim. Minor visual
artifact, but it stems from the same sentinel ambiguity as CR-02 and should be resolved
together.
**Fix:** Once CR-02 distinguishes the states, base `hasData` on a real "populated" flag
(monitors.length > 0) rather than the overloaded `lastFetchedAt`.

### WR-03: Ongoing-outage `elapsedSeconds` can go negative under clock skew

**File:** `server/providers/uptime.ts:129,158`, `client/src/lib/format.ts:16-24`
**Issue:**
`elapsedSeconds: now - log.datetime` (lines 129, 158) assumes the UptimeRobot log
`datetime` is in the past. If the server clock is behind UptimeRobot's, or the API
returns a future-stamped event, `elapsedSeconds` is negative. `formatDuration(negative)`
produces `"-1 min"` / `"-0h -5m"`, surfacing garbage like "still down (-3 min)" in the
digest — the most safety-critical line in the app.
**Fix:** Clamp at the source: `elapsedSeconds: Math.max(0, now - log.datetime)` (both
sites), and/or guard `formatDuration` to treat negatives as 0.

### WR-04: `recoveryTime > now` can misclassify a recovered outage as ongoing under clock skew

**File:** `server/providers/uptime.ts:121-123`
**Issue:**
`const isOngoing = recoveryTime > now || monitor.status === 8 || monitor.status === 9`.
`recoveryTime = log.datetime + log.duration` is derived from UptimeRobot data, while
`now` is the local clock. A small clock skew (local clock behind) can make a genuinely
recovered outage's `recoveryTime` appear to be in the future, flipping it to "still down"
even though `monitor.status` is up. The status check should arguably be the authority for
"currently down," with `recoveryTime` only used to compute duration.
**Fix:** Prefer live `monitor.status` as the source of truth for ongoing vs recovered;
use `recoveryTime` only when status is ambiguous, and add a small tolerance to the
future-time comparison.

### WR-05: `JSON.parse` of config/secrets files is unguarded — a malformed file crashes the request

**File:** `server/config/loader.ts:32`
**Issue:**
`return JSON.parse(readFileSync(filePath, 'utf-8')) as T` will throw a `SyntaxError` if
`secrets.json` or `config.json` is hand-edited to invalid JSON (a likely scenario for a
local tool where the user edits `secrets.json` by hand, per the ConfigBlock instructions).
`loadSecrets()` is called inside `uptimeProvider.fetch()`; the throw propagates to the
route's catch and surfaces as a raw `SyntaxError` message in `response.error`. Not a key
leak, but a confusing failure mode for exactly the first-run editing flow this panel
documents.
**Fix:** Wrap the parse in try/catch and return defaults (or a typed config error) on
parse failure:
```ts
let parsed: unknown
try { parsed = JSON.parse(readFileSync(filePath, 'utf-8')) }
catch { return defaults }
```

### WR-06: CORS origin is hardcoded to the Vite dev port; production/preview origins will be blocked

**File:** `server/app.ts:11`
**Issue:**
`cors({ origin: 'http://localhost:5173' })` hardcodes the Vite dev server port. If the
app is ever served from a built bundle on a different port (e.g. Hono serving static
files on :4000, or a user changing the Vite port), browser requests to `/api/*` will be
blocked by CORS. For a local-only single-origin app the simpler/safer model is to serve
the frontend and API from the same origin (no CORS needed) or read the allowed origin
from config.
**Fix:** Make the allowed origin configurable, or drop CORS for same-origin production
serving and only enable it for the dev port.

## Info

### IN-01: Digest list uses array index as React key

**File:** `client/src/components/panels/UptimePanel.tsx:389-391`
**Issue:** `{resp.data.digest.map((entry, i) => <DigestEntryRow key={i} ... />)}` uses the
array index as the key. Since the digest reorders by `sortKey` and entries can be added/
removed between polls, index keys can cause React to reconcile the wrong rows (state/anim
mismatch). Each `DigestEntry` already carries `outageStartedAt`/`sortKey`.
**Fix:** Use a stable composite key, e.g. `key={`${entry.monitorName}-${entry.outageStartedAt ?? entry.sortKey}`}`.

### IN-02: `MonitorRow` reads `badgeText[status as StatusToken]` but `unknown` is already filtered

**File:** `client/src/components/panels/UptimePanel.tsx:99-115`
**Issue:** `showBadge = status !== 'unknown'` guards the badge, but the `as StatusToken`
cast and the `unknown: ''` map entry are now redundant scaffolding. Harmless, but the
cast hides the fact that `status` is already the right type. Minor cleanliness.
**Fix:** Drop the `as StatusToken` cast; the value is already typed.

### IN-03: `formatDuration` rounds, so a 29-second outage renders "0 min"

**File:** `client/src/lib/format.ts:17`
**Issue:** `Math.round(seconds / 60)` makes sub-30s outages display as "0 min" ("down
0 min, recovered 7:34a"). For an at-a-glance uptime digest this reads oddly. Likely
intentional per the spec, but flagging: consider a "<1 min" floor for very short outages.
**Fix:** `if (seconds < 60) return seconds < 30 ? '<1 min' : '1 min'` or similar, if the
spec allows.

### IN-04: Re-export of `formatLastUpdated` from `UptimePanel` is unused indirection

**File:** `client/src/components/panels/UptimePanel.tsx:444-445`
**Issue:** `export { formatLastUpdated }` re-exports a symbol that already lives in
`@/lib/format`. Consumers should import from the source module; this creates two import
paths for the same function and invites drift.
**Fix:** Remove the re-export; import `formatLastUpdated` directly from `@/lib/format`.

---

_Reviewed: 2026-06-16T00:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
