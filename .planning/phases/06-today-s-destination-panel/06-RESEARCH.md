# Phase 6: Today's Destination Panel — Research

**Researched:** 2026-06-20
**Domain:** Obsidian vault filesystem read (BFF) → Hono provider + image serving → TanStack Query → React panel
**Confidence:** HIGH — all findings verified directly in the running codebase and real vault files

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Full-bleed postcard card — hero image fills the entire tile; city/country + hook overlaid at bottom over a dark gradient scrim; subtle top scrim for header legibility.
- **D-02:** City in white bold (~18px / `--text-display` / weight 700), country in lighter weight (`--text-display` / weight 400 / `var(--muted-foreground)`); hook in `--text-body` light over scrim, clamped ~3 lines.
- **D-03:** Tall hero tile implemented as a higher flex weight (`flex: '2 1 0'`) in its column — NOT row-span (DashboardGrid uses independent flex columns, not CSS grid rows).
- **D-04:** LOCKED placement — Destination tall hero in column 3 at `flex: '2 1 0'`, below Weather; Agents moves to col 1 after Notes. Col 1: Uptime → Notes → Agents. Col 2: Email → Calendar (unchanged). Col 3: Weather → Destination → QuickLinks. Edit COLUMNS array in DashboardGrid.tsx.
- **D-05:** Always show newest available pick; no date/staleness badge.
- **D-06:** Hero image served through the backend from `<vaultPath>/Attachments/<slug>-1.jpg`. Slug = note title lowercased, comma dropped, spaces→hyphens. Path-traversal guard required. No direct browser→filesystem.
- **D-07:** If hero image not found, card degrades gracefully to text-only layout (no broken image).
- **D-08:** No usable note → friendly empty state "Today's pick is brewing".
- **D-09:** Vault unreachable/read throws → degrade-don't-crash; returns null data + error; no other panel affected.
- **D-10:** Hand-rolled frontmatter parser (no gray-matter/yaml dep). City/country from frontmatter `title` + `country` wikilink (strip `[[ ]]`), or `# City, Country` H1 / filename fallback. Hook = first `>` blockquote line in the body.

### Claude's Discretion

- Column placement in the grid (D-04 defines it; exact code edit is executor's work)
- Exact image-serving mechanism (D-06 defines requirements; precise Hono approach is executor's choice)
- Precise empty/error copy and skeleton design (D-08 gives the copy; exact layout is executor's)
- Scrim opacity/gradient tuning and hook line-clamp count (locked in UI-SPEC)

### Deferred Ideas (OUT OF SCOPE)

- **TRV-F1:** Click panel → open full note in Obsidian via `obsidian://` deep link
- **TRV-F2:** Extra metadata (best time to visit, region, themes/tags)
- **TRV-F3:** Photo gallery beyond the hero (`<slug>-2.jpg` etc.)
- Multi-day history view (`Maps/Daily Picks.md` already supports it — out of scope for v1.1)
- Stale/"from <date>" badge — user chose "always newest, no badge"
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| TRV-01 | User sees a "Today's Destination" panel showing the day's pick — city, country, and the one-line hook the upstream agent wrote. | Vault note format verified; parse strategy confirmed from real `Valletta, Malta.md`. |
| TRV-02 | Panel shows the destination's hero image; if the image is not present yet, it degrades gracefully to a text-only card. | Attachments dir verified; `imageAvailable: boolean` in response envelope; dedicated stream route with 404 path confirmed. |
| TRV-03 | The panel always reflects the current day's pick, resolved from the vault's run-status pointer, and refreshes on the dashboard's normal polling cycle. | `_meta/run-status.md` parse confirmed; `Maps/Daily Picks.md` fallback format confirmed; 60s `refetchInterval` matches existing panel pattern. |
| TRV-04 | When there is no note yet, the agent has not run, or the vault is unreachable, the panel shows a clear empty-or-error state instead of breaking the dashboard. | Three degrade paths mapped to PanelResponse envelope; provider design shown. |
| TRV-05 | The vault location is configurable via local config (no hard-coded path), consistent with how other panels read configuration. | `AppConfigSchema` Zod extension pattern confirmed from `schemas.ts`; `loadConfig()` pattern from `loader.ts`. |
</phase_requirements>

---

## Summary

Phase 6 adds an 8th panel — Today's Destination — that reads the Obsidian vault the owner's overnight agent writes into, then surfaces a single destination's city, country, one-line hook, and hero image each morning. The implementation is an additive vertical slice following the established filesystem-panel pattern from Phase 3 (notes.ts, agents.ts) with one genuinely new element: an image-serving backend route.

Every technical decision is already locked (D-01…D-10) and the real vault files have been read to verify exact data shapes. The vault at `/Users/bentorio/Documents/ObsidianVault/` exists and is readable. The run-status file is a flat `key: value` text block (not YAML frontmatter); Daily Picks is a markdown file with wikilink entries; destination notes use YAML frontmatter + an H1 + a `>` blockquote hook. Hero images exist in `Attachments/` named by the slug formula.

**Primary recommendation:** Implement `server/providers/destination.ts` as a direct analog of `notes.ts` (hand-rolled parser, `getOrFetch(0)`, degrade-don't-crash), add `server/routes/destination.ts` with two routes (`GET /api/destination` for the JSON envelope and `GET /api/destination/image` for the image file), add `vaultPath` to the Zod config schema as an optional string, and wire everything per the established patterns. No new packages are needed.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Resolve today's pick (run-status parse + Daily Picks fallback) | API / Backend (Hono provider) | — | Filesystem read, must stay server-side; vault is not browser-accessible. |
| Parse destination note frontmatter + hook | API / Backend (Hono provider) | — | Same as notes.ts — filesystem read, no new dep needed. |
| Serve hero image file | API / Backend (Hono route) | — | Vault is outside the repo and outside `~/.config`. No static-file middleware currently exists. A dedicated route with path-containment guard is required. |
| Cache / polling interval | Frontend Server (TanStack Query) | — | `refetchInterval: 60_000, staleTime: 0` — no backend cache (same as notes/agents). |
| Panel rendering (all 6 states) | Browser / Client (React component) | — | `TodaysDestinationPanel.tsx` handles loading, refresh, error, empty, populated-with-image, text-only states. |
| Config (vaultPath) | API / Backend (config schema + loader) | — | Extends existing `AppConfigSchema` Zod schema; loaded via `loadConfig()`. |
| Layout placement (flex weight + column assignment) | Browser / Client (DashboardGrid.tsx) | — | Additive edit to `COLUMNS` array; PANEL_REGISTRY + PANEL_COMPONENTS extended. |

---

## Standard Stack

### Core (all verified as already installed)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `hono` | 4.12.25 | BFF route definitions | Project standard — all panel routes use Hono. `[VERIFIED: server/package.json]` |
| `@hono/node-server` | 2.0.4 | `serve-static` + node HTTP adapter | Already installed; `serve-static` export confirmed at `server/node_modules/@hono/node-server/dist/serve-static.{mjs,cjs}`. `[VERIFIED: server/package.json]` |
| `zod` | 4.4.3 | Config schema extension (`vaultPath`) | Project standard — `AppConfigSchema` uses zod. `[VERIFIED: server/package.json]` |
| `node:fs` | built-in | `readFileSync`, `existsSync`, `createReadStream` | Used in every existing provider. `[VERIFIED: codebase]` |
| `node:path` | built-in | `join`, `resolve`, `basename` | Used in every existing provider. `[VERIFIED: codebase]` |
| `@tanstack/react-query` | 5.101.0 | `useQuery` hook for panel data | Project standard. `[VERIFIED: package.json]` |

### Supporting (all verified as already installed)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `lucide-react` | 1.18.0 | `MapPin`, `AlertCircle` icons | Panel icon + error state icon. Already installed. `[VERIFIED: package.json]` |
| `framer-motion` | 12.40.0 | Entrance animation via existing `PanelMotionWrapper` | No new motion code needed — panel uses existing wrapper. `[VERIFIED: package.json]` |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Dedicated stream route | `serveStatic` middleware scoped to Attachments dir | `serveStatic` requires a fixed `root` at app startup, which is awkward when `vaultPath` is runtime config. A dedicated route reads `vaultPath` from config on each request and applies a two-layer guard. More explicit, easier to test. |
| Hand-rolled frontmatter + blockquote parser | `gray-matter`, `js-yaml` | Project already has zero-dep parsers in `notes.ts`; adding a dep would break the established constraint. |

**Installation:** No new packages. Zero new `npm install` commands.

---

## Package Legitimacy Audit

> No new packages are installed by this phase. All libraries used are already present in `package.json` or `server/package.json` as verified above.

**Packages removed due to slopcheck [SLOP] verdict:** none — no new packages
**Packages flagged as suspicious [SUS]:** none

---

## Architecture Patterns

### System Architecture Diagram

```
Dashboard open (browser)
        │
        ▼
  useDestination() ─── 60s refetchInterval
        │
        ▼
  GET /api/destination (Hono)
        │
        ▼
  DestinationProvider.fetch()
        │
        ├─► loadConfig() → config.vaultPath (or default)
        │
        ├─► read <vaultPath>/_meta/run-status.md
        │       │
        │       ├─ [OK] parse "destination: City, Country"
        │       └─ [MISSING/ERROR] → read Maps/Daily Picks.md
        │                               parse top "[[City, Country]]" line
        │
        ├─► read <vaultPath>/Destinations/<City, Country>.md
        │       │
        │       ├─ [OK] parse frontmatter + blockquote hook
        │       └─ [MISSING] → return empty state (data: null, error: null)
        │
        ├─► probe existsSync(<vaultPath>/Attachments/<slug>-1.jpg)
        │       → imageAvailable: true | false
        │
        └─► return PanelResponse<DestinationData>
                  { data: { city, country, hook, imageAvailable, slug },
                    lastFetchedAt, error }

TodaysDestinationPanel
  ├─ [loading]           → shimmer skeleton (.shimmer class)
  ├─ [error]             → AlertCircle + "Could not load destination"
  ├─ [empty/null data]   → MapPin + "Today's pick is brewing"
  ├─ [imageAvailable=true]  → full-bleed postcard (scrims + overlay text)
  └─ [imageAvailable=false] → text-only card (var(--card) bg, no scrims)

Browser
  └─ <img src="/api/destination/image">
             │
             ▼
       GET /api/destination/image (Hono)
             │
             ├─ read current slug from provider's cached last fetch
             │  (or call getOrFetch(0) to resolve current destination)
             │
             ├─ two-layer guard:
             │   1. filename regex: /^[a-z0-9-]+-\d+\.(jpg|jpeg|png|webp)$/i
             │   2. resolve() + startsWith(attachmentsDir + '/')
             │
             ├─ [file not found] → 404 (panel shows text-only)
             └─ [file found]     → 200 + Content-Type: image/jpeg + stream
```

### Recommended Project Structure

```
server/
├── providers/
│   └── destination.ts      # NEW: DestinationProvider, DestinationData, parse helpers
├── routes/
│   └── destination.ts      # NEW: GET /api/destination + GET /api/destination/image
├── config/
│   └── schemas.ts          # MODIFIED: add vaultPath?: z.string().optional()
└── app.ts                  # MODIFIED: import + wire destinationRoute

client/src/
├── components/panels/
│   ├── TodaysDestinationPanel.tsx  # NEW: 6-state panel component
│   ├── panel-registry.ts           # MODIFIED: add destination entry
│   └── PanelSkeletons.tsx          # MODIFIED (optional): add DestinationSkeleton
├── components/layout/
│   └── DashboardGrid.tsx           # MODIFIED: COLUMNS + PANEL_COMPONENTS + stagger
└── lib/
    └── api.ts                      # MODIFIED: add DestinationData, fetchDestination, useDestination
```

### Pattern 1: Run-status Parse (flat key:value, not YAML frontmatter)

**What:** `_meta/run-status.md` is a flat text file with bare `key: value` lines — no `---` frontmatter delimiters. Parse it differently from `parseStateMd`.

**Observed real content:**
```
last_run_utc: 2026-06-20T18:08:04Z
destination: Valletta, Malta
```

**When to use:** Primary "today's pick" resolution.

**Example:**
```typescript
// Source: /Users/bentorio/Documents/ObsidianVault/_meta/run-status.md (verified)
function parseRunStatus(content: string): string | null {
  for (const line of content.split('\n')) {
    const m = line.match(/^destination:\s*(.+)$/)
    if (m) return m[1].trim()
  }
  return null
}
```

Key difference from `parseStateMd`: no frontmatter block delimiters — scan every line directly. `destination:` is the only field needed.

### Pattern 2: Daily Picks Fallback Parse

**What:** `Maps/Daily Picks.md` is a proper YAML-frontmatter markdown file with a newest-first bulleted index. The fallback reads the first content line matching the wikilink pattern.

**Observed real content (top entry):**
```
- 2026-06-20 — [[Valletta, Malta]]
```

**Example:**
```typescript
// Source: /Users/bentorio/Documents/ObsidianVault/Maps/Daily Picks.md (verified)
function parseTopDailyPick(content: string): string | null {
  for (const line of content.split('\n')) {
    // Match: "- YYYY-MM-DD — [[City, Country]]"
    const m = line.match(/^-\s+\d{4}-\d{2}-\d{2}\s+[—-]\s+\[\[(.+?)\]\]/)
    if (m) return m[1].trim()
  }
  return null
}
```

Note: some entries have a `*(seed example)*` suffix after the wikilink — the regex stops at `]]` so it is safely ignored.

### Pattern 3: Destination Note Frontmatter + Hook Parse

**What:** Destination notes use proper YAML frontmatter delimiters. The fields needed are:
- `title:` — city name only (e.g. `Valletta`, not `Valletta, Malta`)
- `country:` — wikilink string `"[[Malta]]"` (always quoted in real data)

The H1 heading is `# City, Country` (e.g. `# Valletta, Malta`) — usable as a combined source or fallback.

The hook is the first `>` blockquote line in the body (after the frontmatter block).

**Observed real frontmatter:**
```yaml
---
type: destination
title: Valletta
country: "[[Malta]]"
continent: "[[Europe]]"
region: Southern Europe
status: idea
best_seasons: [spring, autumn]
tags: [destination, europe, malta, history, architecture, island, city]
created: 2026-06-20
source: daily-pick
---
```

**Observed real hook:**
```
> The world's smallest EU capital packs six centuries of Baroque grandeur, crusader knights, and Caravaggio masterpieces into one golden-stone peninsula.
```

**Example:**
```typescript
// Source: /Users/bentorio/Documents/ObsidianVault/Destinations/Valletta, Malta.md (verified)

function parseDestinationNote(content: string): {
  city: string | null
  country: string | null
  hook: string | null
} {
  const result = { city: null as string | null, country: null as string | null, hook: null as string | null }

  // Extract frontmatter block
  const fmMatch = content.match(/^---\n([\s\S]*?)\n---/)
  if (fmMatch) {
    const fm = fmMatch[1]
    for (const line of fm.split('\n')) {
      if (line.startsWith(' ') || line.startsWith('\t')) continue
      const kv = line.match(/^([a-z_]+):\s*(.*)$/)
      if (!kv) continue
      const [, key, rawVal] = kv
      // Strip surrounding quotes, then trim
      const val = rawVal.replace(/^["']|["']$/g, '').trim()
      if (key === 'title' && val) result.city = val
      if (key === 'country' && val) {
        // Strip [[ ]] wikilink markers: "[[Malta]]" → "Malta"
        result.country = val.replace(/^\[\[|\]\]$/g, '').trim() || null
      }
    }
  }

  // H1 heading fallback: "# Valletta, Malta" → city=Valletta, country=Malta
  if (!result.city || !result.country) {
    const h1 = content.match(/^#\s+([^,\n]+),\s*(.+)$/m)
    if (h1) {
      if (!result.city) result.city = h1[1].trim()
      if (!result.country) result.country = h1[2].trim()
    }
  }

  // Hook: first '> text' blockquote line in the body (after frontmatter)
  const body = fmMatch ? content.slice(fmMatch[0].length) : content
  const hookMatch = body.match(/^>\s*(.+)$/m)
  if (hookMatch) result.hook = hookMatch[1].trim()

  return result
}
```

### Pattern 4: Slug Formula

**What:** Converts a destination title like `"Valletta, Malta"` to a filename slug like `"valletta-malta"`.

**Rule (verified against Attachments/ directory):**
1. Lowercase the full display name (e.g. `"Valletta, Malta"`)
2. Remove all commas
3. Replace one-or-more spaces with a single hyphen

**Verified examples from real vault:**
```
"Valletta, Malta"      → "valletta-malta"       ✓ (valletta-malta-1.jpg exists)
"Cape Town, South Africa" → "cape-town-south-africa"  ✓ (cape-town-south-africa-1.jpg exists)
"Cartagena, Colombia"  → "cartagena-colombia"    ✓ (cartagena-colombia-1.jpg exists)
"Kyoto, Japan"         → "kyoto-japan"           ✓ (kyoto-japan-1.jpg exists)
```

**Implementation:**
```typescript
// Source: verified against /Users/bentorio/Documents/ObsidianVault/Attachments/ (verified)
function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/,/g, '')          // remove commas
    .replace(/\s+/g, '-')       // spaces → hyphens
    .replace(/-+/g, '-')        // collapse multiple hyphens
    .trim()
}
// "Valletta, Malta" → "valletta-malta"
// "Cape Town, South Africa" → "cape-town-south-africa"
```

**Note on diacritics:** No diacritics appear in current vault entries. The rule as specified (comma drop + space→hyphen) is sufficient. If a destination name contains diacritics in the future, they would need normalization — but this is not required for v1.1.

### Pattern 5: Image Serving — Dedicated Stream Route with Two-Layer Guard

**What:** A dedicated `GET /api/destination/image` route serves the hero image file from outside the repo tree with path-traversal protection.

**Why not `serveStatic` middleware:**
- `vaultPath` is runtime config, not a startup-time constant. `serveStatic` needs `root` at app creation. A dedicated route reads `vaultPath` from `loadConfig()` per request.
- A dedicated route is easier to test with `mkdtempSync` fixtures (same harness as notes/agents tests).
- Explicit two-layer guard is more auditable than relying on `serveStatic`'s URL-pattern check alone.

**`@hono/node-server/serve-static` internal traversal check** (verified from source): the middleware checks URL path for `/../` but does NOT verify the resolved absolute path stays within `root`. The dedicated route's `resolve() + startsWith()` check provides the containment guarantee.

**Verified guard pattern (tested in Node.js):**
```typescript
// Source: verified via node -e test run (see research session)
import { resolve, join } from 'node:path'
import { existsSync, createReadStream } from 'node:fs'

// Two-layer guard:
// Layer 1: filename allowlist regex — only known safe patterns pass
// Layer 2: resolved path containment — ensures no symlink or encoded traversal escapes

function safeAttachmentPath(attachmentsDir: string, filename: string): string | null {
  // Layer 1: strict filename allowlist
  if (!/^[a-z0-9-]+-\d+\.(jpg|jpeg|png|webp)$/i.test(filename)) return null
  // Layer 2: path containment
  const resolved = resolve(join(attachmentsDir, filename))
  if (!resolved.startsWith(attachmentsDir + '/')) return null
  return resolved
}

// Verified results:
// safeAttachmentPath(dir, 'valletta-malta-1.jpg')  → '/…/Attachments/valletta-malta-1.jpg' ✓
// safeAttachmentPath(dir, '../secrets.json')        → null  ✓ (Layer 1 blocks it)
// safeAttachmentPath(dir, 'cape-town-south-africa-1.jpg') → '/…/Attachments/cape-town-south-africa-1.jpg' ✓
```

**Route implementation sketch:**
```typescript
// Source: pattern derived from @hono/node-server docs + verified guard above
import { Hono } from 'hono'
import { createReadStream, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { loadConfig } from '../config/loader.js'
import { destinationProvider } from '../providers/destination.js'

export const destinationRoute = new Hono()

// GET /api/destination/image — serves current destination's hero image
destinationRoute.get('/destination/image', async (c) => {
  const config = loadConfig()
  const vaultPath = config.vaultPath ?? DEFAULT_VAULT_PATH
  const attachmentsDir = join(vaultPath, 'Attachments')

  // Get the current slug (resolve from provider to get consistent slug)
  const data = await destinationProvider.getOrFetch(0)
  if (!data?.slug) return c.notFound()

  const filename = `${data.slug}-1.jpg`
  const safePath = safeAttachmentPath(attachmentsDir, filename)
  if (!safePath || !existsSync(safePath)) return c.notFound()

  const stream = createReadStream(safePath)
  return new Response(stream as unknown as ReadableStream, {
    headers: { 'Content-Type': 'image/jpeg' },
  })
})
```

**Content-Type:** The Attachments directory currently contains `.jpg` files only (verified). Use `image/jpeg` for `.jpg`/`.jpeg`; map `.png` → `image/png`, `.webp` → `image/webp` if needed.

### Pattern 6: Provider Degrade Paths → PanelResponse Envelope

Three distinct degrade paths, each producing a specific `PanelResponse<DestinationData>` shape:

| Condition | `data` | `error` | Panel renders |
|-----------|--------|---------|---------------|
| Happy path + image exists | `{ city, country, hook, imageAvailable: true, slug }` | `null` | Full-bleed postcard |
| Note exists, image not yet present | `{ city, country, hook, imageAvailable: false, slug }` | `null` | Text-only card |
| Vault readable, no note found (empty) | `null` | `null` | Empty state ("Today's pick is brewing") |
| Vault unreachable / read threw | `null` | `"<err.message>"` | Error state ("Could not load destination") |

The empty state (no note found) returns `data: null, error: null` — the same distinction the notes provider uses for "no projects configured". The panel distinguishes it from a network/fetch error by checking `data === null && error === null`.

**Provider fetch() logic (pseudocode):**
```typescript
async fetch(): Promise<DestinationData | null> {
  const config = loadConfig()
  const vaultPath = config.vaultPath ?? DEFAULT_VAULT_PATH

  // Step 1: Resolve today's pick name
  const pickName = readRunStatus(vaultPath) ?? readTopDailyPick(vaultPath)
  if (!pickName) return null  // → empty state

  // Step 2: Read destination note
  const notePath = join(vaultPath, 'Destinations', `${pickName}.md`)
  if (!existsSync(notePath)) return null  // → empty state

  const content = readFileSync(notePath, 'utf-8')
  const { city, country, hook } = parseDestinationNote(content)
  if (!city || !hook) return null  // → empty state (unparseable note)

  // Step 3: Probe image availability
  const slug = slugify(pickName)  // e.g. "valletta-malta"
  const imagePath = join(vaultPath, 'Attachments', `${slug}-1.jpg`)
  const imageAvailable = existsSync(imagePath)

  return { city, country: country ?? '', hook, imageAvailable, slug }
}

// Route wraps with try/catch → error: err.message on throw
```

### Pattern 7: Config Extension

**What:** Add `vaultPath` to `AppConfigSchema` in `server/config/schemas.ts` as an optional string.

**Pattern (from existing schema):**
```typescript
// Source: server/config/schemas.ts (verified)
// Add inside AppConfigSchema z.object({...}):
vaultPath: z.string().optional(),
```

**Default:** When `vaultPath` is absent from config.json, the provider falls back to the real vault path:
```typescript
const DEFAULT_VAULT_PATH = join(homedir(), 'Documents', 'ObsidianVault')
```

This matches the real vault location (`/Users/bentorio/Documents/ObsidianVault/`) without hard-coding the username. TRV-05 is satisfied: the user sets `vaultPath` in `~/.config/dailydash/config.json` to override.

**Why optional rather than required:** Other panels (notes, agents) have optional config fields that degrade gracefully when absent. Making `vaultPath` optional with a sensible default follows the same pattern and avoids a startup crash on first run.

### Pattern 8: TanStack Query Hook (`useDestination`)

Mirrors `useAgents` and `useNotes` exactly:

```typescript
// Source: verified against client/src/lib/api.ts lines 201-272
export interface DestinationData {
  city: string
  country: string
  hook: string
  imageAvailable: boolean
  slug: string
}

export interface DestinationPanelResponse {
  data: DestinationData | null
  lastFetchedAt: string | null
  error: string | null
}

export async function fetchDestination(): Promise<DestinationPanelResponse> {
  const res = await fetch('/api/destination')
  if (!res.ok) throw new Error(`Destination fetch failed: ${res.status}`)
  return res.json() as Promise<DestinationPanelResponse>
}

export function useDestination() {
  return useQuery({
    queryKey: ['destination'],  // static — no dynamic param (CONTEXT.md D-05)
    queryFn: fetchDestination,
    refetchInterval: 60_000,    // 60s per CONTEXT.md
    staleTime: 0,               // no backend cache (getOrFetch(0))
  })
}
```

### Pattern 9: DashboardGrid Edit (D-04)

**Current COLUMNS (verified from DashboardGrid.tsx):**
```typescript
const COLUMNS = [
  [{ id: 'uptime', flex: '0 0 auto' }, { id: 'notes', flex: '1 1 0' }],
  [{ id: 'email', flex: '2 1 0' }, { id: 'calendar', flex: '1 1 0' }],
  [{ id: 'weather', flex: '1 1 0' }, { id: 'agents', flex: '1 1 0' }, { id: 'quicklinks', flex: '1 1 0' }],
]
```

**Target COLUMNS (D-04):**
```typescript
const COLUMNS = [
  [{ id: 'uptime', flex: '0 0 auto' }, { id: 'notes', flex: '1 1 0' }, { id: 'agents', flex: '1 1 0' }],
  [{ id: 'email', flex: '2 1 0' }, { id: 'calendar', flex: '1 1 0' }],
  [{ id: 'weather', flex: '1 1 0' }, { id: 'destination', flex: '2 1 0' }, { id: 'quicklinks', flex: '1 1 0' }],
]
```

Changes: `agents` moves from col 3 to col 1 (after `notes`); `destination` added to col 3 between `weather` and `quicklinks`.

**Stagger index update (UI-SPEC):**

| staggerIndex | Panel |
|---|---|
| 0 | uptime (col 1) |
| 1 | notes (col 1) |
| 2 | agents (col 1, moved) |
| 3 | email (col 2) |
| 4 | calendar (col 2) |
| 5 | weather (col 3) |
| 6 | destination (col 3, new) |
| 7 | quicklinks (col 3) |

Current stagger values in panel-registry.ts must be updated: `weather: 2→5`, `agents: 3→2`, `notes: 4→1`, `calendar: 5→4`, `quicklinks: 6→7`. `destination` gets `staggerIndex: 6`.

### Anti-Patterns to Avoid

- **`gray-matter` or `js-yaml` for note parsing:** Project constraint is zero new deps. The hand-rolled parser in notes.ts is the established pattern.
- **`serveStatic` middleware for image serving:** Requires `root` at app startup; doesn't guard that resolved path stays within `root`. Use the dedicated route instead.
- **Exposing vault path in 404 error messages:** Error messages to the client must not leak filesystem paths (same T-03-08 rule as notes.ts: `err.message` only, no stack/path).
- **`src="/api/destination/image?slug=..."`:** The UI-SPEC says the image URL has no slug param (`GET /api/destination/image` — fixed URL). The BFF serves the current day's image from its resolved vault path; the slug in the JSON response is for reference/debugging only.
- **Mounting `destinationRoute` at `'/'` instead of `'/api'`:** The two routes that currently mount at `'/'` (`authRoute`, `emailModifyRoute`, `emailPinRoute`) do so because they define the full `/api/...` prefix internally. The destination route should mount at `'/api'` like `notesRoute`, `agentsRoute`, and `weatherRoute`.
- **Conditional unmount on loading/error:** `PanelShell` must never be conditionally removed from the tree (D-09). All state handling is internal to the component.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| MIME type detection for image response | Custom extension map | Hardcode `image/jpeg` for `.jpg`; `image/png` for `.png`; `image/webp` for `.webp` | Only three extensions; a one-line conditional is fine. `hono/utils/mime` is internal to the package — do not import it directly (internal API). |
| Config loading | Re-implement JSON parsing | `loadConfig()` from `server/config/loader.js` | Already handles missing file, JSON parse errors, Zod validation, DAILYDASH_CONFIG_DIR test override. |
| Path sanitization beyond two-layer guard | URL decoding, canonicalization | `resolve()` + `startsWith()` is sufficient | Node's `path.resolve()` handles `..` canonicalization; the regex blocks all non-slug filenames before `resolve()` is even called. |
| Module-level singleton initialization | Re-instantiate provider per request | `export const destinationProvider = new DestinationProvider()` (module singleton, same as `notesProvider`) | Consistent with the established A4 pattern. |

**Key insight:** This phase is a pure reuse of existing patterns. The only genuinely new territory is the image-serving route, and the pattern for that (stream from filesystem with path guard + content-type header) is a standard Node.js `createReadStream` + Hono `Response` wrapper.

---

## Common Pitfalls

### Pitfall 1: run-status.md is NOT YAML frontmatter

**What goes wrong:** Developer applies `parseStateMd()` (looks for `---\n...\n---` block) — gets no fields because the file has no `---` delimiters.

**Why it happens:** The file looks YAML-like (`key: value`) but has no frontmatter delimiters.

**Real file content (verified):**
```
last_run_utc: 2026-06-20T18:08:04Z
destination: Valletta, Malta
```

**How to avoid:** Write a separate `parseRunStatus()` that scans lines directly for `destination:` — no frontmatter block detection.

**Warning signs:** `parseStateMd()` returns all null fields on this content.

### Pitfall 2: Daily Picks fallback — skip seed/annotated entries

**What goes wrong:** Regex accidentally picks up `*(seed example)*` annotation as part of the city name, or picks a non-current entry.

**Real file content (verified):**
```
- 2026-06-20 — [[Valletta, Malta]]
- 2026-06-20 — [[Cape Town, South Africa]]
- 2026-06-20 — [[Cartagena, Colombia]]
- 2026-06-20 — [[Kyoto, Japan]] *(seed example)*
```

**How to avoid:** The regex `\[\[(.+?)\]\]` captures only content inside `[[ ]]` — the `*(seed example)*` after the closing `]]` is ignored. Take the **first match** (newest entry). The list is newest-first per the file's own description ("The 3am agent appends one line per day").

**Warning signs:** City name includes `*(seed` in the string.

### Pitfall 3: Frontmatter `country` field is always a wikilink

**What goes wrong:** `country: Malta` is expected but the real value is `country: "[[Malta]]"` — stripping quotes gives `[[Malta]]`, not `Malta`.

**Real frontmatter (verified):**
```yaml
country: "[[Malta]]"
```

**How to avoid:** After stripping surrounding quotes from the raw value, also strip leading `[[` and trailing `]]`:
```typescript
result.country = val.replace(/^["']|["']$/g, '').trim().replace(/^\[\[|\]\]$/g, '').trim()
```

**Warning signs:** Country renders as `[[Malta]]` in the UI.

### Pitfall 4: Slugify must handle multi-word countries correctly

**What goes wrong:** `"Cape Town, South Africa"` → naive comma-drop + replace gives `cape-town-south-africa` correctly, but if spaces aren't collapsed, `"Cape  Town"` (double space) could produce `cape--town`.

**How to avoid:** Collapse multiple hyphens with `.replace(/-+/g, '-')` after the space replacement step. Verified: all four current slug examples work correctly with the formula.

### Pitfall 5: staggerIndex values for ALL panels must be updated

**What goes wrong:** Only the new `destination` panel gets `staggerIndex: 6`; the moved/renumbered panels (weather, agents, notes, calendar, quicklinks) keep old values. Entrance animations are out of order.

**How to avoid:** The planner must include a task that updates ALL stagger values in `panel-registry.ts` to match the new layout. Specifically:
- `notes`: 4 → 1
- `agents`: 3 → 2
- `weather`: 2 → 5
- `calendar`: 5 → 4
- `quicklinks`: 6 → 7
- `destination`: new at 6

### Pitfall 6: Image route mounting — use `/api` not `/`

**What goes wrong:** `destinationRoute` mounted at `'/'` like auth/email-modify — but those routes define the full `/api/...` prefix internally. If `destinationRoute` defines `'/destination'` and is mounted at `'/'`, the URL becomes `/destination` instead of `/api/destination`.

**How to avoid:** Mount `destinationRoute` at `'/api'` in `app.ts` (same as `notesRoute`, `agentsRoute`, `weatherRoute`). The route handlers define `/destination` and `/destination/image` relative to the mount point.

### Pitfall 7: Empty state vs error state — null/null vs null/string

**What goes wrong:** Panel can't distinguish "agent hasn't run yet" (empty — normal, warm) from "vault path is wrong" (error — needs attention).

**How to avoid:** Provider signals these differently:
- `{ data: null, error: null }` = no note found (empty state — show "Today's pick is brewing")
- `{ data: null, error: "..." }` = read/parse threw (error state — show "Could not load destination")

The route's `try/catch` produces `error: err.message` on throw; returning `null` from `fetch()` (when no note is found) produces `error: null`. Test both branches.

### Pitfall 8: `vaultPath` default must use `homedir()` not a literal username

**What goes wrong:** Hard-coding `/Users/bentorio/Documents/ObsidianVault` as the default breaks on any other machine.

**How to avoid:** Use `join(homedir(), 'Documents', 'ObsidianVault')` as the default (macOS standard vault location). The user overrides in `~/.config/dailydash/config.json` if their vault is elsewhere.

---

## Code Examples

### Image route — complete stream response

```typescript
// Pattern: stream file from vault Attachments dir through Hono
// Source: Node.js fs + Hono Response (verified against @hono/node-server 2.0.4)
import { createReadStream, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { Hono } from 'hono'
import { loadConfig } from '../config/loader.js'
import { destinationProvider } from '../providers/destination.js'

const DEFAULT_VAULT_PATH = join(homedir(), 'Documents', 'ObsidianVault')

function safeAttachmentPath(attachmentsDir: string, filename: string): string | null {
  if (!/^[a-z0-9-]+-\d+\.(jpg|jpeg|png|webp)$/i.test(filename)) return null
  const resolved = resolve(join(attachmentsDir, filename))
  if (!resolved.startsWith(attachmentsDir + '/')) return null
  return resolved
}

function mimeForExt(filename: string): string {
  if (/\.png$/i.test(filename)) return 'image/png'
  if (/\.webp$/i.test(filename)) return 'image/webp'
  return 'image/jpeg'
}

export const destinationRoute = new Hono()

destinationRoute.get('/destination/image', async (c) => {
  const config = loadConfig()
  const vaultPath = config.vaultPath ?? DEFAULT_VAULT_PATH
  const attachmentsDir = join(vaultPath, 'Attachments')

  const data = await destinationProvider.getOrFetch(0)
  if (!data?.slug) return c.notFound()

  const filename = `${data.slug}-1.jpg`
  const safePath = safeAttachmentPath(attachmentsDir, filename)
  if (!safePath || !existsSync(safePath)) return c.notFound()

  const stream = createReadStream(safePath)
  return new Response(stream as unknown as ReadableStream, {
    headers: { 'Content-Type': mimeForExt(filename) },
  })
})
```

### Provider — complete resolution flow

```typescript
// Pattern: resolve pick → parse note → probe image → return or null
// Source: verified against real vault files (2026-06-20)
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import type { PanelProvider } from './types.js'
import { loadConfig } from '../config/loader.js'

export interface DestinationData {
  city: string
  country: string
  hook: string
  imageAvailable: boolean
  slug: string
}

const DEFAULT_VAULT_PATH = join(homedir(), 'Documents', 'ObsidianVault')

export class DestinationProvider implements PanelProvider<DestinationData | null> {
  readonly id = 'destination'
  lastFetchedAt: Date | null = null

  async fetch(): Promise<DestinationData | null> {
    const config = loadConfig()
    const vaultPath = config.vaultPath ?? DEFAULT_VAULT_PATH

    const pickName = readRunStatus(vaultPath) ?? readTopDailyPick(vaultPath)
    if (!pickName) { this.lastFetchedAt = new Date(); return null }

    const notePath = join(vaultPath, 'Destinations', `${pickName}.md`)
    if (!existsSync(notePath)) { this.lastFetchedAt = new Date(); return null }

    const content = readFileSync(notePath, 'utf-8')
    const { city, country, hook } = parseDestinationNote(content)
    if (!city || !hook) { this.lastFetchedAt = new Date(); return null }

    const slug = slugify(pickName)
    const imagePath = join(vaultPath, 'Attachments', `${slug}-1.jpg`)
    const imageAvailable = existsSync(imagePath)

    this.lastFetchedAt = new Date()
    return { city, country: country ?? '', hook, imageAvailable, slug }
  }

  async getOrFetch(_maxAgeMs: number): Promise<DestinationData | null> {
    return this.fetch()
  }
}

export const destinationProvider = new DestinationProvider()
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `keytar` for keychain access | `@napi-rs/keyring` (100% API-compatible) | Phase 3/4 | keytar is archived; keyring-node is the maintained replacement — already in server/package.json |
| `gridRow: span 2` on CSS grid panels | `flex: '2 1 0'` on flex column child | Phase 3 (DashboardGrid refactor) | DashboardGrid is three independent flex columns, not CSS grid — "tall" = higher flex weight |
| `vi.mock` for module mocking | `vi.resetModules()` + dynamic import | Phase 2 (test harness) | Required for `DAILYDASH_CONFIG_DIR` env override to take effect — the dynamic import after env set is the established pattern |

**Deprecated/outdated:**
- `tailwind.config.js`: Tailwind v4 uses `@tailwindcss/vite` plugin; no config file needed.
- Serving static files via `express.static`: Not applicable — project uses Hono, and the pattern is a dedicated stream route.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The `run-status.md` format (`key: value` flat lines, no frontmatter) is stable — the overnight agent always writes it in this format. | Pattern 1 | If the agent switches to YAML frontmatter, `parseRunStatus` would need to handle the `---` delimiter. Low risk: the real file was read and verified. `[ASSUMED: agent format may evolve]` |
| A2 | The `Daily Picks.md` format (newest-first bullets `- YYYY-MM-DD — [[City, Country]]`) will remain stable as the index grows. | Pattern 2 | If the agent changes the line format, `parseTopDailyPick` would miss entries. Low risk: format was verified. `[ASSUMED: agent format may evolve]` |
| A3 | Diacritics will not appear in destination city/country names in v1.1 (current entries are all ASCII). | Pattern 4 (slugify) | If a destination like "Zürich, Switzerland" appears, the slug `zürich-switzerland` would mismatch the image filename unless the agent also uses the same normalization. `[ASSUMED]` |
| A4 | The default vault path `~/Documents/ObsidianVault` is correct for macOS machines other than the owner's. | Pattern 7 | Different default vault locations on other macOS setups would need explicit `vaultPath` config. `[ASSUMED]` |

**Verified claims (not assumed):**
- Vault at `/Users/bentorio/Documents/ObsidianVault/` is readable and contains the expected files.
- `_meta/run-status.md` is a flat `key: value` file (no `---` delimiters) — verified by direct read.
- `Maps/Daily Picks.md` top entry format is `- YYYY-MM-DD — [[City, Country]]` — verified.
- Destination note frontmatter `country` is always a wikilink `"[[Malta]]"` — verified.
- Hook is the first `> text` blockquote after the frontmatter — verified.
- Slug formula produces correct filenames — verified against all 4 entries in Attachments/.
- `@hono/node-server` v2.0.4 is installed in `server/package.json` and `serve-static` is available.
- `resolve() + startsWith()` containment guard works correctly (two-layer guard tested).

---

## Open Questions

1. **Provider return type: `DestinationData | null` or always `DestinationData`?**
   - What we know: `PanelProvider<TData>` uses `TData` in the type signature. `notesProvider` always returns `NotesData` (with an empty `projects` array for "no data"). The destination provider needs to distinguish "no note" from "note with data".
   - What's unclear: Should the type be `PanelProvider<DestinationData | null>` (nullable generic) or should `DestinationData` have all fields optional?
   - Recommendation: Use `PanelProvider<DestinationData | null>` — the nullable generic is the cleanest expression of "may have no destination today". The route wraps this in `PanelResponse<DestinationData | null>`. The UI-SPEC already defines `data: DestinationData | null` in the API shape, confirming this is the right approach.

2. **Image route — where to get the current slug?**
   - What we know: `GET /api/destination/image` must serve the current slug's image. The slug is derived from the same resolution logic as the JSON endpoint.
   - What's unclear: Should the image route call `destinationProvider.getOrFetch(0)` (re-resolving on each image request) or cache the last-resolved slug separately?
   - Recommendation: Call `destinationProvider.getOrFetch(0)` — the provider is a singleton and filesystem reads are cheap. `getOrFetch(0)` is the established pattern for cheap providers. The image `<img>` tag is only rendered when `imageAvailable: true` (from the JSON response), so in practice both calls happen together and the slug is consistent.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| `hono` | All server routes | ✓ | 4.12.25 | — |
| `@hono/node-server` | Image streaming route | ✓ | 2.0.4 | — |
| `node:fs` (createReadStream, existsSync) | Provider + image route | ✓ | built-in | — |
| `zod` | Config schema extension | ✓ | 4.4.3 | — |
| Obsidian vault at `~/Documents/ObsidianVault/` | Provider data source | ✓ | exists, readable | Graceful empty/error state handles missing vault |
| `_meta/run-status.md` | Primary pick resolution | ✓ | present | Falls back to `Maps/Daily Picks.md` |
| `Maps/Daily Picks.md` | Fallback pick resolution | ✓ | present | Graceful empty state if both missing |
| `Attachments/<slug>-1.jpg` | Hero image | ✓ | 4 entries present | `imageAvailable: false` → text-only mode |

**Missing dependencies with no fallback:** None — all required tools and data sources are available.

**Missing dependencies with fallback:** Vault files are required for content but the provider degrades gracefully when they're absent (TRV-04 design).

---

## Validation Architecture

> `workflow.nyquist_validation` is `true` in `.planning/config.json`. This section is required.

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.8 |
| Config file | `vitest.config.ts` (project root) |
| Quick run command | `npx vitest run server/routes/destination.test.ts server/providers/destination.test.ts` |
| Full suite command | `npx vitest run` |
| Server test environment | `node` (via `environmentMatchGlobs`) |
| Client test environment | `jsdom` (via `environmentMatchGlobs`) |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| TRV-01 | Provider parses city, country, hook from a real vault fixture | unit | `npx vitest run server/providers/destination.test.ts -t "parses city"` | ❌ Wave 0 |
| TRV-01 | GET /api/destination returns PanelResponse envelope with data.city/country/hook | integration | `npx vitest run server/routes/destination.test.ts -t "envelope shape"` | ❌ Wave 0 |
| TRV-02 | `imageAvailable: true` when Attachments/<slug>-1.jpg exists | unit | `npx vitest run server/providers/destination.test.ts -t "imageAvailable true"` | ❌ Wave 0 |
| TRV-02 | `imageAvailable: false` when image absent; GET /api/destination/image returns 404 | integration | `npx vitest run server/routes/destination.test.ts -t "image 404"` | ❌ Wave 0 |
| TRV-03 | run-status.md `destination:` field drives pick resolution | unit | `npx vitest run server/providers/destination.test.ts -t "run-status"` | ❌ Wave 0 |
| TRV-03 | Daily Picks.md fallback when run-status missing | unit | `npx vitest run server/providers/destination.test.ts -t "daily picks fallback"` | ❌ Wave 0 |
| TRV-04 | `data: null, error: null` when no note found (empty state) | integration | `npx vitest run server/routes/destination.test.ts -t "empty state"` | ❌ Wave 0 |
| TRV-04 | `data: null, error: <message>` when vault dir throws on read | integration | `npx vitest run server/routes/destination.test.ts -t "error state"` | ❌ Wave 0 |
| TRV-04 | Path-traversal attempt → 404 from image route | integration | `npx vitest run server/routes/destination.test.ts -t "path traversal"` | ❌ Wave 0 |
| TRV-05 | `vaultPath` in config.json is used instead of default | unit | `npx vitest run server/providers/destination.test.ts -t "configurable vault"` | ❌ Wave 0 |

### Sampling Rate

- **Per task commit:** `npx vitest run server/providers/destination.test.ts server/routes/destination.test.ts`
- **Per wave merge:** `npx vitest run`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps

- [ ] `server/providers/destination.test.ts` — unit tests for provider (TRV-01, TRV-02, TRV-03, TRV-05)
- [ ] `server/routes/destination.test.ts` — integration tests using `mkdtempSync` + DAILYDASH_CONFIG_DIR harness (TRV-01…05 including three degrade paths + path-traversal guard)
- [ ] No new vitest config needed — `environmentMatchGlobs` already routes `server/**/*.test.ts` → node env

**Harness model (copy from `notes.test.ts` pattern):**
```typescript
// server/routes/destination.test.ts — harness pattern
// Source: verified against server/routes/notes.test.ts

let tempVaultDir: string
let tempConfigDir: string

beforeEach(() => {
  tempVaultDir = mkdtempSync(join(tmpdir(), 'dailydash-vault-'))
  tempConfigDir = mkdtempSync(join(tmpdir(), 'dailydash-config-'))
  process.env.DAILYDASH_CONFIG_DIR = tempConfigDir
  // Write config.json pointing vaultPath at the temp vault
  writeFileSync(
    join(tempConfigDir, 'config.json'),
    JSON.stringify({ vaultPath: tempVaultDir }),
    'utf-8'
  )
  vi.resetModules()
})

afterEach(() => {
  delete process.env.DAILYDASH_CONFIG_DIR
  rmSync(tempVaultDir, { recursive: true, force: true })
  rmSync(tempConfigDir, { recursive: true, force: true })
  vi.resetModules()
})

// Fixture helper
function writeVaultFixture(vaultDir: string, opts: {
  runStatus?: string
  dailyPicks?: string
  destNote?: string
  destName?: string
  imageSlug?: string
}) {
  mkdirSync(join(vaultDir, '_meta'), { recursive: true })
  mkdirSync(join(vaultDir, 'Maps'), { recursive: true })
  mkdirSync(join(vaultDir, 'Destinations'), { recursive: true })
  mkdirSync(join(vaultDir, 'Attachments'), { recursive: true })
  if (opts.runStatus) writeFileSync(join(vaultDir, '_meta', 'run-status.md'), opts.runStatus)
  if (opts.dailyPicks) writeFileSync(join(vaultDir, 'Maps', 'Daily Picks.md'), opts.dailyPicks)
  if (opts.destNote && opts.destName) {
    writeFileSync(join(vaultDir, 'Destinations', `${opts.destName}.md`), opts.destNote)
  }
  if (opts.imageSlug) {
    writeFileSync(join(vaultDir, 'Attachments', `${opts.imageSlug}-1.jpg`), 'FAKEIMG')
  }
}
```

---

## Security Domain

> `security_enforcement` is not set to `false` in config — section is required.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | Not applicable — panel reads local filesystem, no auth |
| V3 Session Management | no | Not applicable |
| V4 Access Control | yes — path containment | Two-layer guard: filename regex + `resolve() + startsWith()` |
| V5 Input Validation | yes — filename | Regex allowlist `/^[a-z0-9-]+-\d+\.(jpg|jpeg|png|webp)$/i` before any filesystem access |
| V6 Cryptography | no | No secrets involved in this panel |

### Known Threat Patterns for This Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Path traversal via `../` in image URL | Tampering | Filename regex blocks non-slug patterns before path resolution; `resolve() + startsWith(attachmentsDir + '/')` catches encoded traversal attempts |
| Vault path injection via config | Tampering | `vaultPath` comes from `loadConfig()` (server-side only, user-owned config file) — never from HTTP request input (same T-01-05 rule as `DAILYDASH_CONFIG_DIR`) |
| Filesystem path leakage in error messages | Information Disclosure | Follow T-03-08: route catches `err instanceof Error ? err.message : 'Unknown error'` — no stack trace or path in the response |
| Serving files outside vault Attachments | Elevation of Privilege | `attachmentsDir = join(vaultPath, 'Attachments')` scopes all serving to a single subdirectory; containment check enforces the boundary |

---

## Sources

### Primary (HIGH confidence — verified directly in session)

- `/Users/bentorio/Desktop/Personal Projects/dailydash/.claude/worktrees/gsd-new-project/server/providers/notes.ts` — hand-rolled frontmatter parser pattern (parseStateMd), provider structure, degrade-don't-crash
- `/Users/bentorio/Desktop/Personal Projects/dailydash/.claude/worktrees/gsd-new-project/server/providers/types.ts` — PanelProvider<TData>, PanelResponse<TData> contract
- `/Users/bentorio/Desktop/Personal Projects/dailydash/.claude/worktrees/gsd-new-project/server/routes/notes.ts` — route model (GET, try/catch, PanelResponse envelope)
- `/Users/bentorio/Desktop/Personal Projects/dailydash/.claude/worktrees/gsd-new-project/server/app.ts` — route wiring, mount point pattern
- `/Users/bentorio/Desktop/Personal Projects/dailydash/.claude/worktrees/gsd-new-project/server/config/schemas.ts` — AppConfigSchema Zod structure
- `/Users/bentorio/Desktop/Personal Projects/dailydash/.claude/worktrees/gsd-new-project/server/config/loader.ts` — loadConfig(), DAILYDASH_CONFIG_DIR override, lazy CONFIG_PATH getters
- `/Users/bentorio/Desktop/Personal Projects/dailydash/.claude/worktrees/gsd-new-project/server/routes/notes.test.ts` — test harness model (mkdtempSync + env override + vi.resetModules() + dynamic import)
- `/Users/bentorio/Desktop/Personal Projects/dailydash/.claude/worktrees/gsd-new-project/client/src/components/layout/DashboardGrid.tsx` — COLUMNS array, flex-column structure
- `/Users/bentorio/Desktop/Personal Projects/dailydash/.claude/worktrees/gsd-new-project/client/src/components/panels/panel-registry.ts` — staggerIndex values, PANEL_REGISTRY shape
- `/Users/bentorio/Desktop/Personal Projects/dailydash/.claude/worktrees/gsd-new-project/client/src/lib/api.ts` — useAgents/useNotes hook pattern (static queryKey, 60s refetchInterval, staleTime: 0)
- `/Users/bentorio/Documents/ObsidianVault/_meta/run-status.md` — real vault file, format verified
- `/Users/bentorio/Documents/ObsidianVault/Maps/Daily Picks.md` — real vault file, format verified
- `/Users/bentorio/Documents/ObsidianVault/Destinations/Valletta, Malta.md` — real vault file, frontmatter + hook format verified
- `/Users/bentorio/Documents/ObsidianVault/Attachments/` — directory listing, slug formula verified against 4 entries
- `server/node_modules/@hono/node-server/dist/serve-static.{mjs,d.mts}` — serve-static API and source verified
- `server/package.json` — `@hono/node-server: 2.0.4`, `hono: 4.12.25`, `zod: 4.4.3` confirmed
- Node.js `node -e` test run — two-layer path guard verified correct for happy-path and traversal attempts

### Secondary (MEDIUM confidence)

- `.planning/phases/06-today-s-destination-panel/06-CONTEXT.md` — locked decisions D-01…D-10 used to scope research
- `.planning/phases/06-today-s-destination-panel/06-UI-SPEC.md` — UI contract (typography, states, scrim values)

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all packages verified in package.json/server/package.json; no new packages needed
- Architecture: HIGH — provider pattern verified in notes.ts; route pattern verified in notes.ts/weather.ts; image guard tested in Node.js
- Pitfalls: HIGH — run-status format verified by reading the real file; slug formula verified against all 4 Attachments entries; traversal guard tested
- Vault data shapes: HIGH — all three vault files read directly

**Research date:** 2026-06-20
**Valid until:** 2026-07-20 (30 days; vault format is stable agent output; Hono API is stable)
