---
phase: "06-today-s-destination-panel"
plan: "01"
subsystem: "backend"
tags: ["destination", "provider", "route", "tdd", "filesystem", "security"]
dependency_graph:
  requires: []
  provides:
    - "server/providers/destination.ts — DestinationProvider + DestinationData + parsers"
    - "server/routes/destination.ts — GET /api/destination + GET /api/destination/image"
    - "server/config/schemas.ts — vaultPath optional config field"
  affects:
    - "server/app.ts — destinationRoute wired at /api"
tech_stack:
  added: []
  patterns:
    - "Hand-rolled YAML frontmatter parser (no gray-matter/js-yaml dep)"
    - "Two-layer path-traversal guard: filename regex allowlist + resolve+startsWith containment"
    - "Degrade-don't-crash per file read (D-09/D-10)"
    - "TDD RED/GREEN/REFACTOR with mkdtempSync + DAILYDASH_CONFIG_DIR + vi.resetModules + dynamic import"
key_files:
  created:
    - "server/providers/destination.ts"
    - "server/providers/destination.test.ts"
    - "server/routes/destination.ts"
    - "server/routes/destination.test.ts"
  modified:
    - "server/config/schemas.ts"
    - "server/app.ts"
decisions:
  - "safeAttachmentPath exported from providers/destination.ts (not the route) so both provider and route tests can import it directly"
  - "image route returns c.notFound() on error (not 500) — image is optional, no broken panel signal needed"
  - "mimeForExt() inlined in route (3-extension switch) rather than importing hono/utils/mime (internal API)"
metrics:
  duration_minutes: 12
  completed_date: "2026-06-20"
  tasks_completed: 3
  files_changed: 6
---

# Phase 06 Plan 01: Destination Provider + Routes Summary

Vault-reading BFF backend for Today's Destination panel: config-driven provider reads Obsidian vault read-only, resolves today's pick via `_meta/run-status.md` → `Maps/Daily Picks.md` fallback, parses the destination note frontmatter + blockquote hook, probes the hero image, and exposes two routes — `GET /api/destination` JSON envelope and `GET /api/destination/image` path-guarded image stream.

## What Was Built

### server/config/schemas.ts (modified)
Added `vaultPath: z.string().min(1).optional()` to `AppConfigSchema` with JSDoc comment. Follows the `calendarTimeZone` analog. No default in schema — provider handles the `~/Documents/ObsidianVault` default via `homedir()`.

### server/providers/destination.ts (new)
Full provider implementation:
- `parseRunStatus(content)`: flat key:value line-scan for `destination:` (NOT `parseStateMd` — run-status has no `---` delimiters)
- `parseTopDailyPick(content)`: first `[[City, Country]]` match from Daily Picks, non-greedy `.+?` stops at `]]`
- `parseDestinationNote(content)`: hand-rolled YAML frontmatter (skip indented lines, strip `[[ ]]` wikilinks from country) + H1 fallback + blockquote hook extraction
- `slugify(title)`: lowercase + drop commas + spaces→hyphens + collapse multiple hyphens
- `safeAttachmentPath(attachmentsDir, filename)`: two-layer guard (regex allowlist `/^[a-z0-9-]+-\d+\.(jpg|jpeg|png|webp)$/i` + `resolve()+startsWith(attachmentsDir+sep)` containment)
- `DestinationProvider.fetch()`: run-status→daily-picks resolve, note read, parse, image probe — never throws (degrade-don't-crash D-09/D-10)
- `destinationProvider` singleton export

### server/routes/destination.ts (new)
Two Hono routes on a single `destinationRoute` instance:
- `GET /destination`: `PanelResponse<DestinationData | null>` envelope; try/catch sets `response.error = err.message` (T-03-08: no stack/path leak)
- `GET /destination/image`: loads vaultPath from config, calls `getOrFetch(0)` for slug, applies `safeAttachmentPath` guard, reads file with `readFileSync`, returns `Buffer` response with `Content-Type: image/jpeg` and `Cache-Control: no-store`
- `mimeForExt()`: `.png→image/png`, `.webp→image/webp`, else `image/jpeg`

### server/app.ts (modified)
Added `import { destinationRoute } from './routes/destination.js'` and `app.route('/api', destinationRoute)` after `notesRoute` (Pitfall 6: mounted at `/api`, not `/`).

### Test files
- `server/providers/destination.test.ts`: 8 unit tests covering TRV-01/02/03/04/05
- `server/routes/destination.test.ts`: 9 integration tests covering envelope shape, image 200/404, empty state, error state (no path leak), path-traversal guard

## TDD Gate Compliance

| Gate | Commit | Status |
|------|--------|--------|
| RED (test) | f893ed8 | 14 tests failing — correct |
| GREEN (feat provider) | 8b4d2b4 | 8 provider tests pass |
| GREEN (feat route) | d3e6efd | All 17 tests pass; 336/336 full suite |

## Verification Results

| Command | Result |
|---------|--------|
| `npx vitest run server/providers/destination.test.ts` | 8/8 passed |
| `npx vitest run server/routes/destination.test.ts` | 9/9 passed |
| `npx vitest run` (full suite) | 336/336 passed (33 test files) |
| `git diff server/package.json package.json` | empty — zero new deps |

## Commits

| Hash | Type | Description |
|------|------|-------------|
| f893ed8 | test | RED: failing provider + route tests + contract stub |
| 8b4d2b4 | feat | GREEN: implement destination provider (parse + resolve + degrade) |
| d3e6efd | feat | GREEN: destination JSON + guarded image routes, wire into app |

## Deviations from Plan

None — plan executed exactly as written. The `safeAttachmentPath` function was implemented in `destination.ts` (where the contract stub was placed) rather than being "moved" to the route file, since both the provider and route tests import it. The route re-exports it for test convenience. This matches the spirit of the plan (export from destination.ts so route tests can assert on it directly).

## Threat Surface Scan

All surfaces covered by the plan's threat model (T-06-01 through T-06-SC):
- Path traversal guard implemented and tested (T-06-01, T-06-02)
- No stack trace or absolute path in error responses (T-06-03) — asserted in test
- `vaultPath` comes only from `loadConfig()`, never from HTTP input (T-06-04)
- Zero new packages installed (T-06-SC)

No new threat surfaces discovered beyond the plan's threat register.

## Self-Check

### Files exist:
- server/providers/destination.ts: FOUND
- server/providers/destination.test.ts: FOUND
- server/routes/destination.ts: FOUND
- server/routes/destination.test.ts: FOUND

### Commits exist:
- f893ed8: FOUND (test(06-01): add failing...)
- 8b4d2b4: FOUND (feat(06-01): implement destination provider...)
- d3e6efd: FOUND (feat(06-01): add destination JSON + guarded image routes...)

## Self-Check: PASSED
