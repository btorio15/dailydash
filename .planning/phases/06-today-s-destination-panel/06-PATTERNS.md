# Phase 6: Today's Destination Panel - Pattern Map

**Mapped:** 2026-06-20
**Files analyzed:** 9 (4 new, 3 modified, 2 new tests + 1 component test)
**Analogs found:** 8 / 9 (image-serving route has no codebase precedent)

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `server/providers/destination.ts` | provider | file-I/O | `server/providers/notes.ts` | exact |
| `server/routes/destination.ts` (JSON route) | route | request-response | `server/routes/notes.ts` | exact |
| `server/routes/destination.ts` (image route) | route | file-I/O / streaming | none in codebase | no analog |
| `client/src/components/panels/TodaysDestinationPanel.tsx` | component | request-response | `client/src/components/panels/ProjectNotesPanel.tsx` | exact |
| `useDestination()` in `client/src/lib/api.ts` | hook | request-response | `useNotes()` / `useAgents()` in `client/src/lib/api.ts` | exact |
| `server/app.ts` (wire route) | config | — | existing `app.route('/api', ...)` calls | exact |
| `server/config/schemas.ts` (add `vaultPath`) | config | — | existing optional fields in `AppConfigSchema` | exact |
| `client/src/components/panels/panel-registry.ts` | config | — | existing entries (e.g. `quicklinks` entry) | exact |
| `client/src/components/layout/DashboardGrid.tsx` | layout | — | existing `COLUMNS` and `PANEL_COMPONENTS` | exact |
| `server/providers/destination.test.ts` | test | file-I/O | `server/providers/agents.test.ts` | exact |
| `server/routes/destination.test.ts` | test | request-response | `server/routes/notes.test.ts` | exact |
| `client/src/components/panels/TodaysDestinationPanel.test.tsx` | test | request-response | `server/routes/notes.test.ts` | role-match |

---

## Pattern Assignments

### `server/providers/destination.ts` (provider, file-I/O)

**Analog:** `server/providers/notes.ts`

**Imports pattern** (lines 1–4):
```typescript
import { readFileSync, existsSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import type { PanelProvider } from './types.js'
import { loadConfig } from '../config/loader.js'
```

**Public types pattern** (lines 6–18, adapted):
```typescript
export interface DestinationData {
  city: string
  country: string
  hook: string
  imageAvailable: boolean
  slug: string           // e.g. "valletta-malta"
}
```

**Frontmatter parser pattern** (notes.ts lines 40–139):
The hand-rolled frontmatter parser in `notes.ts` is the exact model. It:
- Matches the `---\n...\n---` block with `content.match(/^---\n([\s\S]*?)\n---/)`
- Line-scans with `for (const line of frontmatter.split('\n'))`
- Skips indented lines (`if (line.startsWith(' ') || line.startsWith('\t')) continue`)
- Extracts `key: value` pairs with `/^([a-z_]+):\s*(.*)$/`
- Strips quotes: `rawVal.replace(/^["']|["']$/g, '').trim()`

For the destination note, extend this to also:
- Extract `title` frontmatter field (city name source)
- Extract `country` frontmatter field (strip `[[ ]]` wikilinks: `val.replace(/^\[\[|\]\]$/g, '').trim()`)
- Extract the first `>` blockquote in the body (hook): scan lines after frontmatter for `/^\s*>\s*(.+)$/`
- Derive `slug` from city+country: `"${city}, ${country}".toLowerCase().replace(/,/g, '').replace(/\s+/g, '-')`

**Degrade-don't-crash pattern** (notes.ts lines 217–288):
```typescript
// Per-file degrade: never let a read error crash the provider
if (!isAbsolute(notePath)) {
  return degradedResult()
}
if (existsSync(notePath)) {
  try {
    const content = readFileSync(notePath, 'utf-8')
    // ... parse ...
  } catch {
    // File exists but unreadable — degrade (D-10)
  }
}
```

**Provider class pattern** (notes.ts lines 292–327):
```typescript
export class DestinationProvider implements PanelProvider<DestinationData> {
  readonly id = 'destination'
  lastFetchedAt: Date | null = null

  async fetch(): Promise<DestinationData> {
    const config = loadConfig()
    // ... resolve vault path from config.vaultPath ...
    // ... read _meta/run-status.md, fallback to Maps/Daily Picks.md ...
    // ... read Destinations/<City>, <Country>.md ...
    // ... parse frontmatter + blockquote hook ...
    // ... check Attachments/<slug>-1.jpg exists for imageAvailable ...
    this.lastFetchedAt = new Date()
    return { city, country, hook, imageAvailable, slug }
  }

  // D-12: no cache — filesystem reads are cheap
  async getOrFetch(_maxAgeMs: number): Promise<DestinationData> {
    return this.fetch()
  }
}

// A4: Singleton export — never re-instantiate per request
export const destinationProvider = new DestinationProvider()
```

**Path-traversal guard pattern** (agents.ts lines 122–128):
```typescript
// Path traversal guard — defense-in-depth.
// VAULT_ROOT is resolved (absolute) so containment is a real comparison.
const resolved = resolve(filePath)
if (!resolved.startsWith(VAULT_ROOT + sep)) {
  // refuse — not within the vault
}
```
Apply this same guard when resolving `Destinations/<name>.md` and `Attachments/<slug>-1.jpg` — both must be confirmed to start with `vaultPath + sep`.

---

### `server/routes/destination.ts` — JSON panel data route (route, request-response)

**Analog:** `server/routes/notes.ts` (lines 1–26)

**Complete pattern to copy verbatim, substituting names:**
```typescript
import { Hono } from 'hono'
import type { PanelResponse } from '../providers/types.js'
import type { DestinationData } from '../providers/destination.js'
import { destinationProvider } from '../providers/destination.js'

export const destinationRoute = new Hono()

destinationRoute.get('/destination', async (c) => {
  const response: PanelResponse<DestinationData> = {
    data: null,
    lastFetchedAt: null,
    error: null,
  }

  try {
    // D-12: maxAgeMs=0 — filesystem reads are cheap, always fetch fresh
    const data = await destinationProvider.getOrFetch(0)
    response.data = data
    response.lastFetchedAt = destinationProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    // T-03-08: use only err.message; no stack/path beyond the message
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }

  return c.json(response)
})
```

**Additional image-serving route — NO ANALOG EXISTS in codebase.**

This is the first file-serving route in the project. Hono provides two mechanisms:
1. `serveStatic` middleware (Hono built-in) — serves a static directory but requires the path to be configured at startup, not per-request. Difficult to scope to a runtime-config `vaultPath`.
2. Manual stream route — read the file with Node `fs.readFileSync` (or `fs.createReadStream`) and return a `Response` with the correct `Content-Type`. More explicit and testable.

**Recommended pattern (manual, no third-party dependency):**
```typescript
import { readFileSync, existsSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { loadConfig } from '../config/loader.js'

destinationRoute.get('/destination/image', async (c) => {
  try {
    const config = loadConfig()
    const vaultPath = config.vaultPath   // from the new config field
    if (!vaultPath) {
      return c.text('Vault path not configured', 404)
    }

    // Resolve slug from the already-fetched provider (or re-derive from config)
    // For simplicity: use destinationProvider's last cached slug
    // (the provider always runs before the image is requested — panel fetches both)
    const data = await destinationProvider.getOrFetch(0)
    if (!data.imageAvailable) {
      return c.text('No image', 404)
    }

    const imagePath = join(vaultPath, 'Attachments', `${data.slug}-1.jpg`)

    // Path-traversal guard — must be within vaultPath/Attachments/
    const attachmentsRoot = resolve(join(vaultPath, 'Attachments'))
    const resolvedImage = resolve(imagePath)
    if (!resolvedImage.startsWith(attachmentsRoot + sep)) {
      return c.text('Forbidden', 403)
    }

    if (!existsSync(resolvedImage)) {
      return c.text('Not found', 404)
    }

    const buffer = readFileSync(resolvedImage)
    return new Response(buffer, {
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' },
    })
  } catch (err) {
    return c.text('Image unavailable', 500)
  }
})
```

**Note for planner:** The CONTEXT.md (D-06) explicitly states "planner decides the exact mechanism." The manual readFileSync approach is recommended because: (a) it reuses the path-traversal guard pattern from `agents.ts`, (b) it is trivially testable in the vitest harness with `mkdtempSync` fixture, and (c) it requires no new middleware setup. `Cache-Control: no-store` is appropriate since the daily image changes.

---

### `client/src/components/panels/TodaysDestinationPanel.tsx` (component, request-response)

**Analog:** `client/src/components/panels/ProjectNotesPanel.tsx`

**Imports pattern** (ProjectNotesPanel.tsx lines 19–29, adapted):
```typescript
import { MapPin, AlertCircle } from 'lucide-react'
import { useDestination } from '@/lib/api'
import { PanelShell } from './PanelShell'
import { Button } from '@/components/ui/button'
```
Note: No `ScrollArea` or `Separator` needed for this panel. `NotesSkeleton` is replaced by an inline shimmer `<div>`.

**Main component structure pattern** (ProjectNotesPanel.tsx lines 252–321):
```typescript
export function TodaysDestinationPanel() {
  const { data: resp, isLoading, isFetching, isError, refetch } = useDestination()

  const destination = resp?.data ?? null
  const lastFetchedAt = resp?.lastFetchedAt ?? null

  const hasData = !isLoading && destination !== null
  const contentOpacity = isFetching && hasData ? 0.6 : 1

  return (
    <PanelShell
      name="TODAY'S DESTINATION"
      Icon={MapPin}
      refreshLabel="Refresh destination"
      isLoading={isLoading}
      isFetching={isFetching}
      onRefresh={() => refetch()}
      lastFetchedAt={lastFetchedAt}
      statusDot="unknown"
    >
      {isLoading ? (
        <LoadingSkeleton />
      ) : (
        <div style={{ ... transition: 'opacity 150ms ease-out', opacity: contentOpacity ... }}>
          {(isError || resp?.error) ? (
            <ErrorBlock onRetry={() => refetch()} />
          ) : destination === null ? (
            <EmptyBlock />
          ) : destination.imageAvailable ? (
            <HeroImageLayout destination={destination} />
          ) : (
            <TextOnlyLayout destination={destination} />
          )}
        </div>
      )}
    </PanelShell>
  )
}
```

**ErrorBlock pattern** (ProjectNotesPanel.tsx lines 158–199):
```typescript
function ErrorBlock({ onRetry }: { onRetry: () => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
                  justifyContent: 'center', gap: 'var(--space-2)', textAlign: 'center', height: '100%' }}>
      <AlertCircle style={{ width: '16px', height: '16px', color: 'var(--status-down)', flexShrink: 0 }}
                   aria-hidden="true" />
      <p style={{ fontSize: 'var(--text-body)', fontWeight: 400, color: 'var(--foreground)', margin: 0 }}>
        Could not load destination
      </p>
      <p style={{ fontSize: 'var(--text-label)', color: 'var(--muted-foreground)', margin: 0 }}>
        Check your vault config, then retry.
      </p>
      <Button variant="outline" size="sm" onClick={onRetry}>Retry Connection</Button>
    </div>
  )
}
```

**EmptyBlock pattern** (ProjectNotesPanel.tsx lines 201–248, icon/copy adapted per UI-SPEC):
```typescript
function EmptyBlock() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
                  justifyContent: 'center', gap: 'var(--space-2)', textAlign: 'center', height: '100%' }}>
      <MapPin style={{ width: '30px', height: '30px', color: 'var(--muted-foreground)',
                       opacity: 0.55, flexShrink: 0 }} aria-hidden="true" />
      <p style={{ fontSize: 'var(--text-body)', fontWeight: 700, color: 'var(--foreground)', margin: 0 }}>
        Today's pick is brewing
      </p>
      <p style={{ fontSize: 'var(--text-label)', color: 'var(--muted-foreground)',
                  margin: 0, lineHeight: 1.45, maxWidth: '200px' }}>
        The overnight agent hasn't dropped a destination yet. Check back this morning.
      </p>
    </div>
  )
}
```

**PanelShell CardContent zero-padding override** (UI-SPEC § Panel Shell Integration):
The hero image must fill edge-to-edge. Override CardContent padding to 0 by passing a style on the inner content wrapper. PanelShell's `CardContent` has `padding: 'var(--space-2)'` hardcoded (PanelShell.tsx line 176). The panel cannot override that prop directly — wrap children in a `position: relative` container that negates the padding:
```typescript
// Inside PanelShell children, for hero mode:
<div style={{ position: 'relative', margin: 'calc(-1 * var(--space-2))', height: 'calc(100% + var(--space-2) * 2)', overflow: 'hidden' }}>
  {/* hero image + scrims + overlay body */}
</div>
```
Alternatively, the executor may confirm PanelShell already has `overflow: hidden` on CardContent (line 178) and use `inset: 0` absolute positioning on the image container — this also works since `overflow: hidden` on the CardContent clips the bleed.

**Scrim and overlay pattern** (unique to this panel per UI-SPEC — no existing analog):
```typescript
// Scrim divs — pointer-events: none, aria-hidden, z-index 1
<div aria-hidden="true" style={{
  position: 'absolute', top: 0, left: 0, right: 0, height: '90px',
  background: 'linear-gradient(to bottom, oklch(0 0 0 / 0.55), transparent)',
  zIndex: 1, pointerEvents: 'none',
}} />
<div aria-hidden="true" style={{
  position: 'absolute', left: 0, right: 0, bottom: 0, height: '62%',
  background: 'linear-gradient(to top, oklch(0.08 0.01 264 / 0.92) 22%, oklch(0.08 0.01 264 / 0.55) 55%, transparent)',
  zIndex: 1, pointerEvents: 'none',
}} />
```

---

### `useDestination()` in `client/src/lib/api.ts` (hook, request-response)

**Analog:** `useNotes()` and `useAgents()` in `client/src/lib/api.ts`

**Interface block pattern** (api.ts lines 212–241, adapted):
```typescript
// ─── Destination panel ────────────────────────────────────────────────────────

/**
 * Client-side mirror of server's DestinationData (server/providers/destination.ts).
 */
export interface DestinationData {
  city: string
  country: string
  hook: string
  imageAvailable: boolean
  slug: string
}

/**
 * Client-side mirror of server PanelResponse<DestinationData> envelope.
 */
export interface DestinationPanelResponse {
  data: DestinationData | null
  lastFetchedAt: string | null
  error: string | null
}
```

**fetchDestination pattern** (api.ts lines 247–253, adapted):
```typescript
export async function fetchDestination(): Promise<DestinationPanelResponse> {
  const res = await fetch('/api/destination')
  if (!res.ok) {
    throw new Error(`Destination fetch failed: ${res.status}`)
  }
  return res.json() as Promise<DestinationPanelResponse>
}
```

**useDestination hook pattern** (api.ts lines 265–272, the useNotes exact form):
```typescript
export function useDestination() {
  return useQuery({
    queryKey: ['destination'],    // static key — no dynamic param (CONTEXT D-05)
    queryFn: fetchDestination,
    refetchInterval: 60_000,      // 60s poll cadence (UI-SPEC § API Shape)
    staleTime: 0,                 // no cache — filesystem reads cheap (matches useNotes/useAgents)
  })
}
```

---

### `server/app.ts` — wire route (config, additive modification)

**Analog:** existing `app.route('/api', notesRoute)` call (app.ts lines 8 and 27)

**Import pattern** (app.ts line 8):
```typescript
import { destinationRoute } from './routes/destination.js'
```
Add after the existing `notesRoute` import.

**Wire pattern** (app.ts line 27):
```typescript
app.route('/api', destinationRoute)
```
Add after `app.route('/api', notesRoute)`. The image sub-route (`/destination/image`) is part of `destinationRoute` and wires automatically.

**Mount style note:** The JSON data route uses `app.route('/api', ...)` (same as notes/agents/weather). The image route is a GET handler on the same `destinationRoute` Hono instance at `/destination/image` — it therefore mounts at `/api/destination/image` without any special root-level mounting. This differs from `authRoute` (which mounts at `/` due to its own `/api/auth/...` prefix). Do NOT use the root-mount pattern for `destinationRoute`.

---

### `server/config/schemas.ts` — add `vaultPath` field (config, additive modification)

**Analog:** existing optional fields in `AppConfigSchema` (schemas.ts lines 1–52)

**Pattern for optional string with default** (analogous to `calendarTimeZone`, line 22):
```typescript
/**
 * Absolute path to the owner's Obsidian vault root.
 * Used by the destination provider to read daily pick notes read-only.
 * Defaults to ~/Documents/ObsidianVault (CONTEXT.md canonical_refs).
 */
vaultPath: z.string().min(1).optional(),
```

**Alternatively, with a default** (analogous to `projectDirs` which has `.default([])`):
```typescript
vaultPath: z
  .string()
  .min(1)
  .default(join(homedir(), 'Documents', 'ObsidianVault')),
```
Note: Using a default requires importing `homedir` from `node:os` at the top of schemas.ts. The optional-no-default form is simpler and matches `calendarTimeZone`'s pattern. The provider should handle the undefined case by reading `homedir()` directly (like `agents.ts` line 84: `resolve(process.env.DAILYDASH_JOBS_DIR ?? join(homedir(), '.claude', 'jobs'))`).

**Insert location:** After the `location` field (lines 26–30) and before `todoSync` (line 43), following the existing field ordering pattern. Add JSDoc comment per project convention.

---

### `client/src/components/panels/panel-registry.ts` — register panel (config, additive)

**Analog:** existing entries, particularly `quicklinks` (the current last entry, lines 63–70)

**Pattern to copy and adapt** (panel-registry.ts lines 63–70):
```typescript
// Current last entry:
{
  id: 'quicklinks',
  label: 'QUICK LINKS',
  icon: 'Link',
  colSpan: 1,
  rowSpan: 1,
  staggerIndex: 6,   // currently 6 (0-based, 7th panel)
},
```

**New entry to add** (append after quicklinks, staggerIndex updated per UI-SPEC layout):
```typescript
{
  id: 'destination',
  label: "TODAY'S DESTINATION",
  icon: 'MapPin',
  colSpan: 1,
  rowSpan: 2,        // conceptual — actual height from flex weight, not CSS rowSpan
  staggerIndex: 6,   // Destination = index 6 (0-based); QuickLinks moves to index 7
},
```

**Stagger resequencing required** (UI-SPEC § Layout & Placement stagger table):
All existing `staggerIndex` values must be updated. The new column-by-column top-to-bottom order:

| staggerIndex | Panel id | Current staggerIndex |
|---|---|---|
| 0 | uptime | 0 (unchanged) |
| 1 | notes | 4 → **1** |
| 2 | agents | 3 → **2** |
| 3 | email | 1 → **3** |
| 4 | calendar | 5 → **4** |
| 5 | weather | 2 → **5** |
| 6 | destination | new → **6** |
| 7 | quicklinks | 6 → **7** |

Also update the JSDoc comment block at the top of the file to reflect the new layout.

---

### `client/src/components/layout/DashboardGrid.tsx` — grid placement (layout, additive + modification)

**Analog:** existing `PANEL_COMPONENTS`, `STAGGER_INDEX`, and `COLUMNS` patterns (DashboardGrid.tsx lines 31–64)

**PANEL_COMPONENTS addition** (DashboardGrid.tsx lines 31–39):
```typescript
// Add import at top:
import { TodaysDestinationPanel } from '@/components/panels/TodaysDestinationPanel'

// Add entry to PANEL_COMPONENTS (PanelId type must include 'destination'):
const PANEL_COMPONENTS: Record<PanelId, React.ReactNode> = {
  uptime: <UptimePanel />,
  email: <EmailPanel />,
  weather: <WeatherPanel />,
  agents: <AgentsPanel />,
  notes: <ProjectNotesPanel />,
  calendar: <CalendarPanel />,
  quicklinks: <QuickLinksPanel />,
  destination: <TodaysDestinationPanel />,   // ADD
}
```

**COLUMNS modification** (DashboardGrid.tsx lines 50–64, full replacement per D-04):
```typescript
const COLUMNS: Array<Array<{ id: PanelId; flex: string }>> = [
  // Col 1: Uptime → Notes → Agents (Agents moved from col 3)
  [
    { id: 'uptime', flex: '0 0 auto' },
    { id: 'notes', flex: '1 1 0' },
    { id: 'agents', flex: '1 1 0' },      // MOVED from col 3
  ],
  // Col 2: Email → Calendar (unchanged)
  [
    { id: 'email', flex: '2 1 0' },
    { id: 'calendar', flex: '1 1 0' },
  ],
  // Col 3: Weather → Destination (new hero) → QuickLinks
  [
    { id: 'weather', flex: '1 1 0' },
    { id: 'destination', flex: '2 1 0' },  // NEW — tall hero, same weight as Email
    { id: 'quicklinks', flex: '1 1 0' },
  ],
]
```

**STAGGER_INDEX** (DashboardGrid.tsx lines 41–44): This is derived automatically from `PANEL_REGISTRY.map(p => [p.id, p.staggerIndex])` — no direct edit needed here; it picks up the updated values from `panel-registry.ts`. The planner should note this dependency.

---

## Test Pattern Assignments

### `server/providers/destination.test.ts` (test, file-I/O)

**Analog:** `server/providers/agents.test.ts`

**Harness pattern** (agents.test.ts lines 1–64):
```typescript
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let tempVaultDir: string

beforeEach(() => {
  tempVaultDir = mkdtempSync(join(tmpdir(), 'dailydash-destination-test-'))
  process.env.DAILYDASH_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'dailydash-config-test-'))
  // Write config.json pointing at tempVaultDir
  writeFileSync(
    join(process.env.DAILYDASH_CONFIG_DIR, 'config.json'),
    JSON.stringify({ vaultPath: tempVaultDir }),
    'utf-8',
  )
  vi.resetModules()
})

afterEach(() => {
  const configDir = process.env.DAILYDASH_CONFIG_DIR!
  delete process.env.DAILYDASH_CONFIG_DIR
  rmSync(tempVaultDir, { recursive: true, force: true })
  rmSync(configDir, { recursive: true, force: true })
  vi.resetModules()
})
```

**Fixture helper pattern** (agents.test.ts lines 21–38, adapted):
```typescript
/** Write a vault fixture with _meta/run-status.md, destination note, and optional image */
function writeVaultFixture(vaultDir: string, opts: {
  runStatusContent?: string
  destinationNote?: { name: string; content: string }
  imageSlug?: string
}) {
  mkdirSync(join(vaultDir, '_meta'), { recursive: true })
  mkdirSync(join(vaultDir, 'Destinations'), { recursive: true })
  mkdirSync(join(vaultDir, 'Attachments'), { recursive: true })
  mkdirSync(join(vaultDir, 'Maps'), { recursive: true })

  if (opts.runStatusContent) {
    writeFileSync(join(vaultDir, '_meta', 'run-status.md'), opts.runStatusContent, 'utf-8')
  }
  if (opts.destinationNote) {
    writeFileSync(join(vaultDir, 'Destinations', opts.destinationNote.name),
                  opts.destinationNote.content, 'utf-8')
  }
  if (opts.imageSlug) {
    writeFileSync(join(vaultDir, 'Attachments', `${opts.imageSlug}-1.jpg`), 'FAKE_IMAGE', 'utf-8')
  }
}
```

**Dynamic import pattern** (agents.test.ts line 82):
```typescript
const { destinationProvider } = await import('./destination.js')
const data = await destinationProvider.fetch()
```

**Key test cases to cover:**
- Happy path: run-status + note + image → all fields populated, `imageAvailable: true`
- Fallback: no run-status → reads `Maps/Daily Picks.md` top line
- No image: note exists but no `Attachments/<slug>-1.jpg` → `imageAvailable: false`
- No vault config: degrade returns null-like empty response, no throw
- Malformed run-status: returns fallback or empty state, no throw (D-09)

---

### `server/routes/destination.test.ts` (test, request-response)

**Analog:** `server/routes/notes.test.ts`

**Harness pattern** (notes.test.ts lines 1–74):
```typescript
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { PanelResponse } from '../providers/types.js'
import type { DestinationData } from '../providers/destination.js'

type DestinationBody = PanelResponse<DestinationData>

let tempConfigDir: string
let tempVaultDir: string

beforeEach(() => {
  tempConfigDir = mkdtempSync(join(tmpdir(), 'dailydash-destination-route-test-'))
  tempVaultDir = mkdtempSync(join(tmpdir(), 'dailydash-vault-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempConfigDir
  writeFileSync(
    join(tempConfigDir, 'config.json'),
    JSON.stringify({ vaultPath: tempVaultDir }),
    'utf-8',
  )
  vi.resetModules()
})

afterEach(() => {
  vi.unstubAllGlobals()
  delete process.env.DAILYDASH_CONFIG_DIR
  rmSync(tempConfigDir, { recursive: true, force: true })
  rmSync(tempVaultDir, { recursive: true, force: true })
  vi.resetModules()
})
```

**Dynamic app import + fetch pattern** (notes.test.ts lines 92–99):
```typescript
const { app } = await import('../app.js')
const res = await app.fetch(new Request('http://localhost/api/destination'))
expect(res.status).toBe(200)
const body = (await res.json()) as DestinationBody
expect(Object.keys(body)).toHaveLength(3)  // data, lastFetchedAt, error
```

**Image route test pattern** (no analog — new territory):
```typescript
it('GET /api/destination/image returns 200 + image/jpeg when image exists', async () => {
  // ... write fixture with image ...
  const { app } = await import('../app.js')
  const res = await app.fetch(new Request('http://localhost/api/destination/image'))
  expect(res.status).toBe(200)
  expect(res.headers.get('Content-Type')).toBe('image/jpeg')
})

it('GET /api/destination/image returns 404 when imageAvailable is false', async () => {
  // ... write fixture without image file ...
  const { app } = await import('../app.js')
  const res = await app.fetch(new Request('http://localhost/api/destination/image'))
  expect(res.status).toBe(404)
})
```

---

### `client/src/components/panels/TodaysDestinationPanel.test.tsx` (test, component)

**Analog:** `server/routes/notes.test.ts` (harness pattern only — component tests use different tooling)

The existing test suite does not contain component-level React tests (no `@testing-library/react` imports found in the codebase). If the planner includes this test, it should follow the same describe/it/expect structure but use `vi.mock('@/lib/api')` to stub `useDestination`, and either `@testing-library/react` or a lightweight render check. The harness details (vi.resetModules, mock shapes) mirror the server test patterns above. Planner may flag this as lower priority if no component testing infrastructure exists.

---

## Shared Patterns

### Degrade-don't-crash (D-09 / D-10)
**Source:** `server/providers/notes.ts` (lines 217–288) and `server/providers/agents.ts` (lines 113–175)
**Apply to:** `server/providers/destination.ts` for every file read

Every `readFileSync` / `existsSync` call in the provider must be wrapped in try/catch. Missing files return null fields; unreadable files return null fields; the provider never throws. Only the `PanelProvider.fetch()` method itself may throw (caught by the route's try/catch, which sets `response.error`).

```typescript
// Pattern: per-read degrade
let content: string | null = null
if (existsSync(filePath)) {
  try {
    content = readFileSync(filePath, 'utf-8')
  } catch {
    // unreadable — degrade (D-10)
  }
}
```

### Error handling in routes
**Source:** `server/routes/notes.ts` (lines 15–24) — identical in all existing panel routes
**Apply to:** `server/routes/destination.ts` JSON handler

```typescript
try {
  const data = await destinationProvider.getOrFetch(0)
  response.data = data
  response.lastFetchedAt = destinationProvider.lastFetchedAt?.toISOString() ?? null
} catch (err) {
  // T-03-08: use only err.message; no stack/path beyond the message
  response.error = err instanceof Error ? err.message : 'Unknown error'
}
return c.json(response)
```

### CSS token-only styling
**Source:** `client/src/components/panels/ProjectNotesPanel.tsx` throughout; `client/src/components/panels/PanelShell.tsx` throughout
**Apply to:** `client/src/components/panels/TodaysDestinationPanel.tsx`

All color/spacing/radius values use `var(--token-name)` inline style syntax (no Tailwind color utilities, no hex values). The two documented exceptions for this panel are the scrim gradient values (`oklch(0 0 0 / 0.55)` and `oklch(0.08 0.01 264 / 0.92)`) which are intentional image-layer constants per UI-SPEC § Color.

### Static query key + staleTime: 0 for filesystem panels
**Source:** `useNotes()` and `useAgents()` in `client/src/lib/api.ts` (lines 265–272, 201–208)
**Apply to:** `useDestination()` in `client/src/lib/api.ts`

No dynamic param in `queryKey` (unlike `useUptime`/`useEmail` which key on `lastOpenedAt`). `staleTime: 0` because there is no backend cache and no rate limit to protect. `refetchInterval: 60_000`.

### Test harness: mkdtempSync + DAILYDASH_CONFIG_DIR + vi.resetModules + dynamic import
**Source:** `server/routes/notes.test.ts` (lines 62–74) and `server/providers/agents.test.ts` (lines 54–64)
**Apply to:** `server/providers/destination.test.ts` and `server/routes/destination.test.ts`

The four-step harness must be followed exactly:
1. `mkdtempSync` in `beforeEach` for isolated temp directory
2. Set `process.env.DAILYDASH_CONFIG_DIR` before any import
3. `vi.resetModules()` in both `beforeEach` AND `afterEach` (module singletons re-init on next import)
4. `await import('./destination.js')` (or `'../app.js'`) INSIDE each test body, after env is set

---

## No Analog Found

| File / Feature | Role | Data Flow | Reason |
|---|---|---|---|
| `GET /api/destination/image` handler | route | file-I/O / binary response | No file-serving or binary response route exists anywhere in the codebase. No `serveStatic`, no `createReadStream`, no `Content-Type: image/*` precedent. The manual `readFileSync` + `new Response(buffer, { headers: { 'Content-Type': 'image/jpeg' } })` pattern is the recommended approach — it reuses existing `existsSync`/`resolve`/`sep` path-traversal guard conventions from `agents.ts` and is testable in the same vitest harness. |

---

## Metadata

**Analog search scope:** `server/providers/`, `server/routes/`, `server/config/`, `server/app.ts`, `client/src/components/panels/`, `client/src/components/layout/`, `client/src/lib/api.ts`
**Files scanned:** 12 source files read in full
**Pattern extraction date:** 2026-06-20
