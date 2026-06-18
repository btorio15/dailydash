---
phase: 05-weather-quick-links-polish
plan: 02
subsystem: quick-links-panel
tags: [quick-links, config-route, Zod-validator, TDD, panel, BFF, D-10, QL-01]
dependency_graph:
  requires: [05-01]
  provides: [quick-links-panel, useConfig-hook, config-route, relaxed-url-validator]
  affects: [DashboardGrid, api.ts, server/app.ts, server/config/schemas.ts]
tech_stack:
  added: []
  patterns:
    - configRoute mirrors notesRoute (synchronous loadConfig, plain JSON object, not PanelResponse envelope)
    - useConfig mirrors useLabels (staleTime Infinity, refetchOnWindowFocus false — static config)
    - QuickLinksPanel mirrors AgentsPanel (own PanelShell, 4-state machine, config-driven render)
    - URL scheme dispatch via isWebUrl regex — bare <a href> for app schemes (no window.open, D-09/Pitfall 6)
    - Icon resolution priority: config Lucide name > Google S2 favicon (hostname only, T-05-06) > monogram
    - CSS-variable tokens only throughout QuickLinksPanel (D-14 enforced)
key_files:
  created:
    - server/config/schemas.test.ts
    - server/routes/config.ts
    - server/routes/config.test.ts
    - client/src/components/panels/QuickLinksPanel.tsx
    - client/src/components/panels/QuickLinksPanel.test.tsx
  modified:
    - server/config/schemas.ts
    - server/app.ts
    - client/src/lib/api.ts
    - client/src/components/layout/DashboardGrid.tsx
decisions:
  - "QuickLinksPanel test wraps renders in TooltipProvider — Radix Tooltip requires Provider context; TooltipContent not in jsdom DOM until hover (portaled), so aria-label is used to assert tile accessibility"
  - "Tooltip content assertion changed from getAllByText to getByRole link + aria-label — jsdom does not render portaled TooltipContent without user hover events"
  - "url: z.string().min(1) for quickLinks (D-10) — accepts spotify://, discord://, obsidian://, steam://open/main; agentEndpoints left as z.string().url() (unchanged)"
metrics:
  duration: "~10 min"
  completed: "2026-06-18T04:22:00Z"
  tasks_completed: 2
  files_modified: 9
---

# Phase 5 Plan 02: Quick Links Panel Summary

**One-liner:** Relaxed Zod URL validator (D-10) + GET /api/config route (public fields only, T-05-05) + useConfig (staleTime Infinity) + QuickLinksPanel (icon-only 4-col grid, http vs app-scheme dispatch, Lucide/favicon/monogram icon resolution, D-13 empty hint) + DashboardGrid quicklinks dispatch.

## What Was Built

### Task 1: Relaxed Zod Validator + GET /api/config route

**server/config/schemas.ts:** Changed `url: z.string().url()` to `url: z.string().min(1)` for `quickLinks[].url` (D-10). This allows `spotify://`, `discord://`, `obsidian://`, `steam://open/main` etc. The `agentEndpoints` validator (`z.string().url()`) was intentionally left unchanged.

**server/config/schemas.test.ts** (new): 9 tests covering app-scheme acceptance (spotify://, obsidian://, steam://open/main), https:// regression, empty string rejection (T-05-03), and agentEndpoints regression.

**server/routes/config.ts** (new): Exposes `GET /api/config` returning only `{ quickLinks, location }` — the two public config fields. Never reads SecretsConfig. Never spreads the full AppConfig (T-05-05).

**server/routes/config.test.ts** (new): 4 tests covering happy path (quickLinks + location returned), empty quickLinks, and T-05-05 leak guard (no uptimeRobotApiKey, anthropicApiKey, googleRefreshToken, googleClientId, googleClientSecret in the response body).

**server/app.ts:** Added `import { configRoute }` and `app.route('/api', configRoute)` after weatherRoute.

### Task 2: useConfig + QuickLinksPanel + DashboardGrid

**client/src/lib/api.ts:** Added `QuickLink` type, `ConfigResponse` interface, `fetchConfig()`, and `useConfig()` (staleTime: Infinity, refetchOnWindowFocus: false — mirrors useLabels static-stale pattern).

**client/src/components/panels/QuickLinksPanel.tsx** (new, 230+ lines):
- `isWebUrl(url)` — regex for http(s) detection
- `Monogram` — first-letter fallback in var(--muted) box with CSS-variable tokens
- `FaviconIcon` — Google S2 favicon using `new URL(url).hostname` only (T-05-06); onError swaps to monogram
- `LinkIcon` — D-07 resolution: config Lucide name → favicon → monogram
- `LinkTile` — Radix Tooltip wrapper; `<a href>` with spread target/rel for web links only; no window.open (D-09/Pitfall 6); aria-label for accessibility (D-06)
- `ErrorBlock` — error heading + retry button
- `EmptyBlock` — D-13 hint: "~/.config/dailydash/config.json" + "{ label, url, icon? }" shape text
- `QuickLinksPanel` — 4-column grid (D-08), statusDot primary/unknown, PanelShell with Refresh button

**client/src/components/panels/QuickLinksPanel.test.tsx** (new): 10 tests — tile count, target/_blank/rel for https, no-target for app schemes, aria-label per tile, empty state config path + shape text, error state + Retry Connection, refetch call on retry, loading skeleton.

**client/src/components/layout/DashboardGrid.tsx:** Added `import { QuickLinksPanel }` and `panel.id === 'quicklinks' ? <QuickLinksPanel />` dispatch branch after weather branch.

## Quick Links Seed (D-12)

Add these 8 links to `~/.config/dailydash/config.json` to populate the Quick Links panel on first use:

```json
{
  "quickLinks": [
    { "label": "Gmail",               "url": "https://mail.google.com" },
    { "label": "YouTube",             "url": "https://youtube.com" },
    { "label": "GitHub",              "url": "https://github.com" },
    { "label": "Cloudflare Workers", "url": "https://dash.cloudflare.com" },
    { "label": "Spotify",             "url": "spotify://",           "icon": "Music" },
    { "label": "Steam",               "url": "steam://open/main",    "icon": "Gamepad2" },
    { "label": "Discord",             "url": "discord://",           "icon": "MessageSquare" },
    { "label": "Obsidian",            "url": "obsidian://",          "icon": "BookOpen" }
  ]
}
```

Web links (Gmail, YouTube, GitHub, Cloudflare) will show site favicons. App scheme links (Spotify, Steam, Discord, Obsidian) will show the specified Lucide icon. All 4 web links open in a new tab; all 4 app scheme links launch the native app without a blank tab.

Note: `spotify://` launches Spotify on macOS (bare scheme). UAT (Plan 05-03) will verify that clicking the tile opens the app and no blank tab is left open. If the bare scheme doesn't work, the seed can be updated to `spotify:` (the native URI format).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] TooltipProvider required for Radix Tooltip in tests**
- **Found during:** Task 2 (first test run)
- **Issue:** Radix Tooltip throws "Tooltip must be used within TooltipProvider" in jsdom. The `<Tooltip>` component requires the Provider context injected by `<TooltipProvider>`.
- **Fix:** Added `TooltipProvider` wrapper helper in the test file. Radix Tooltip content is portaled and not in jsdom DOM until hover, so the test for "Tooltip content" was updated to assert `aria-label` on the anchor tile instead.
- **Files modified:** `client/src/components/panels/QuickLinksPanel.test.tsx`
- **Commit:** ba1fbc5

**2. [Rule 1 - Bug] TooltipContent not in DOM in jsdom (portaled)**
- **Found during:** Task 2 (test refinement)
- **Issue:** `screen.getAllByText('Discord')` failed because Radix portals TooltipContent outside the component and only renders it on hover — jsdom doesn't trigger hover events.
- **Fix:** Changed test from `getAllByText` to `getByRole('link', { name: 'Discord' })` + `toHaveAttribute('aria-label', 'Discord')`. This validates the same accessibility requirement (D-06 label on tile) without depending on tooltip portal behavior.
- **Files modified:** `client/src/components/panels/QuickLinksPanel.test.tsx`
- **Commit:** ba1fbc5

## Known Stubs

None. The QuickLinksPanel is fully wired to `useConfig()` which reads from `GET /api/config` which reads from the user's `~/.config/dailydash/config.json`. The empty state (D-13) is intentional and not a stub — it correctly handles the "no links configured" case with a helpful hint.

## Threat Flags

No new threat surface beyond what was planned in the threat model. The T-05-05 leak guard test confirms secrets are never returned by `/api/config`. The favicon hostname isolation (T-05-06) is implemented and no raw URL appears in `<img src>`.

## Test Results

- `npx vitest run server/config/schemas.test.ts server/routes/config.test.ts client/src/components/panels/QuickLinksPanel.test.tsx` → 23/23 passed
- `npx vitest run` (full suite) → 289/289 passed (23 new tests, no regressions from 266 baseline)

## Self-Check: PASSED

- `server/config/schemas.test.ts` — exists, 9 tests
- `server/routes/config.ts` — exists
- `server/routes/config.test.ts` — exists, 4 tests
- `client/src/components/panels/QuickLinksPanel.tsx` — exists, 230+ lines
- `client/src/components/panels/QuickLinksPanel.test.tsx` — exists, 10 tests
- Task 1 commit: ab40fa9 — verified in git log
- Task 2 commit: ba1fbc5 — verified in git log
