# Phase 5: Weather, Quick Links + Polish — Pattern Map

**Mapped:** 2026-06-17
**Files analyzed:** 9 new/modified files
**Analogs found:** 9 / 9

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `server/providers/weather.ts` | provider | request-response (BFF fetch + TTL cache) | `server/providers/calendar.ts` | exact |
| `server/routes/weather.ts` | route | request-response | `server/routes/calendar.ts` | exact |
| `server/routes/config.ts` | route | request-response (sync config read) | `server/routes/notes.ts` | role-match |
| `client/src/lib/api.ts` — `useWeather` | hook | request-response (TanStack Query) | `client/src/lib/api.ts` — `useCalendar` | exact |
| `client/src/lib/api.ts` — `useConfig` | hook | request-response (static/infinite stale) | `client/src/lib/api.ts` — `useLabels` | exact |
| `client/src/components/panels/WeatherPanel.tsx` | component | request-response (data panel) | `client/src/components/panels/CalendarPanel.tsx` | exact |
| `client/src/components/panels/QuickLinksPanel.tsx` | component | CRUD (config-driven render) | `client/src/components/panels/AgentsPanel.tsx` | role-match |
| `client/src/components/layout/DashboardGrid.tsx` | component | — (branch dispatch extension) | `client/src/components/layout/DashboardGrid.tsx` | exact (self-modify) |
| `server/config/schemas.ts` | config/validation | — (Zod schema change) | `server/config/schemas.ts` | exact (self-modify) |

---

## Pattern Assignments

### `server/providers/weather.ts` (provider, request-response + TTL cache)

**Analog:** `server/providers/calendar.ts`

**Imports pattern** (calendar.ts lines 24-27):
```typescript
import type { PanelProvider } from './types.js'
import { loadConfig } from '../config/loader.js'
// (No googleapis — weather has no OAuth dependency)
```

**Class skeleton pattern** (calendar.ts lines 158-162, 356-369):
```typescript
export class WeatherProvider implements PanelProvider<WeatherData> {
  readonly id = 'weather'
  lastFetchedAt: Date | null = null
  private cachedData: WeatherData | null = null

  async fetch(): Promise<WeatherData> {
    // ... ip-api.com → open-meteo fetch logic ...
    this.lastFetchedAt = new Date()
    this.cachedData = mapToWeatherData(wx)
    return this.cachedData
  }

  async getOrFetch(maxAgeMs: number): Promise<WeatherData> {
    const now = Date.now()
    if (
      this.cachedData &&
      this.lastFetchedAt &&
      now - this.lastFetchedAt.getTime() < maxAgeMs
    ) {
      return this.cachedData
    }
    return this.fetch()
  }
}

export const weatherProvider = new WeatherProvider()
```

**getOrFetch TTL cache pattern** (calendar.ts lines 356-366):
```typescript
async getOrFetch(maxAgeMs: number): Promise<CalendarData> {
  const now = Date.now()
  if (
    this.cachedData &&
    this.lastFetchedAt &&
    now - this.lastFetchedAt.getTime() < maxAgeMs
  ) {
    return this.cachedData
  }
  return this.fetch()
}
```

**Error handling pattern** (calendar.ts lines 332-349):
```typescript
} catch (err) {
  const msg = err instanceof Error ? err.message : 'Unknown error'
  // For weather: no auth error classification needed — just rethrow
  throw new Error(msg)
}
```

**Location override pattern** (D-04 — config overrides IP auto-detect):
```typescript
const config = loadConfig()
let lat: number, lon: number, timezone: string
if (config.location?.lat != null && config.location?.lng != null) {
  lat = config.location.lat
  lon = config.location.lng
  timezone = 'auto'
} else {
  // HTTP-only — MUST be called from backend only (ip-api.com free tier)
  const geoRes = await fetch('http://ip-api.com/json?fields=status,lat,lon,timezone')
  if (!geoRes.ok) throw new Error('Geo-IP lookup failed')
  const geo = await geoRes.json() as { status: string; lat: number; lon: number; timezone: string }
  if (geo.status !== 'success') throw new Error('Geo-IP lookup failed')
  lat = geo.lat; lon = geo.lon; timezone = geo.timezone
}
```

**Singleton export pattern** (calendar.ts line 369):
```typescript
export const calendarProvider = new CalendarProvider()
// → copy as:
export const weatherProvider = new WeatherProvider()
```

---

### `server/routes/weather.ts` (route, request-response)

**Analog:** `server/routes/calendar.ts`

**Full file pattern** (calendar.ts lines 1-25):
```typescript
import { Hono } from 'hono'
import type { PanelResponse } from '../providers/types.js'
import type { WeatherData } from '../providers/weather.js'
import { weatherProvider } from '../providers/weather.js'

export const weatherRoute = new Hono()

weatherRoute.get('/weather', async (c) => {
  const response: PanelResponse<WeatherData> = {
    data: null,
    lastFetchedAt: null,
    error: null,
  }

  try {
    // 10-min cache TTL — weather changes slowly
    const data = await weatherProvider.getOrFetch(600_000)
    response.data = data
    response.lastFetchedAt = weatherProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }

  return c.json(response)
})
```

---

### `server/routes/config.ts` (route, synchronous config read)

**Analog:** `server/routes/notes.ts` (same pattern: synchronous provider/loader + `c.json(response)`)

**Notes route pattern** (notes.ts lines 1-26):
```typescript
import { Hono } from 'hono'
import { loadConfig } from '../config/loader.js'

export const configRoute = new Hono()

configRoute.get('/config', (c) => {
  // loadConfig() is synchronous — no try/catch needed for the route itself
  // (loader already has JSON.parse try/catch)
  const config = loadConfig()
  // Return ONLY the public (non-secret) subset — never SecretsConfig fields
  return c.json({
    quickLinks: config.quickLinks,
    location: config.location,
  })
})
```

Note: Unlike notesRoute which uses the `PanelResponse` envelope, the config route returns a plain JSON object — there is no `data/lastFetchedAt/error` wrapper because Quick Links has no polling/error state at the route level.

---

### `server/app.ts` — route registration (modification)

**Analog:** `server/app.ts` existing route registration pattern (lines 1-39)

**Import + registration pattern** (app.ts lines 14, 37):
```typescript
// ADD to imports:
import { weatherRoute } from './routes/weather.js'
import { configRoute } from './routes/config.js'

// ADD to registrations (after calendarRoute):
app.route('/api', weatherRoute)
app.route('/api', configRoute)
```

The existing pattern mounts routes at `/api` prefix. `weatherRoute` and `configRoute` follow the same pattern as `calendarRoute` (lines 14 and 37 of app.ts — direct `/api` mount, no root-level mount needed since these have no auth paths).

---

### `client/src/lib/api.ts` — `useWeather` hook addition

**Analog:** `useCalendar` (api.ts lines 610-637)

**Full useCalendar pattern to copy** (api.ts lines 614-637):
```typescript
// fetchWeather — mirrors fetchCalendar exactly
export async function fetchWeather(): Promise<WeatherPanelResponse> {
  const res = await fetch('/api/weather')
  if (!res.ok) {
    throw new Error(`Weather fetch failed: ${res.status}`)
  }
  return res.json() as Promise<WeatherPanelResponse>
}

// useWeather — mirrors useCalendar exactly, same 10-min cadence
export function useWeather() {
  return useQuery({
    queryKey: ['weather'],
    queryFn: fetchWeather,
    refetchInterval: 600_000,
    staleTime: 590_000,
  })
}
```

---

### `client/src/lib/api.ts` — `useConfig` hook addition

**Analog:** `useLabels` (api.ts lines 376-383) — same `staleTime: Infinity` + `refetchOnWindowFocus: false` for static/config data

**useLabels pattern to copy** (api.ts lines 341-383):
```typescript
export async function fetchConfig(): Promise<ConfigResponse> {
  const res = await fetch('/api/config')
  if (!res.ok) {
    throw new Error(`Config fetch failed: ${res.status}`)
  }
  return res.json() as Promise<ConfigResponse>
}

export function useConfig() {
  return useQuery({
    queryKey: ['config'],
    queryFn: fetchConfig,
    staleTime: Infinity,          // config.json doesn't change at runtime
    refetchOnWindowFocus: false,  // no re-fetch on tab switch
  })
}
```

---

### `client/src/components/panels/WeatherPanel.tsx` (component, data panel)

**Analog:** `client/src/components/panels/CalendarPanel.tsx`

**Imports pattern** (CalendarPanel.tsx lines 37-46):
```typescript
import { useState } from 'react'
import { Cloud, AlertCircle } from 'lucide-react'  // swap Calendar → Cloud
import { useWeather } from '@/lib/api'
import { PanelShell } from './PanelShell'
import { WeatherSkeleton } from './PanelSkeletons'  // new skeleton to create
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
```

**Main component hook destructuring pattern** (CalendarPanel.tsx lines 551-571):
```typescript
export function WeatherPanel() {
  const { data: resp, isLoading, isFetching, isError, refetch } = useWeather()

  const current = resp?.data?.current ?? null
  const daily = resp?.data?.daily ?? null
  const hourly = resp?.data?.hourly ?? []
  const lastFetchedAt = resp?.lastFetchedAt ?? null
  const responseError = resp?.error ?? null

  // statusDot: --primary when data populated, --unknown otherwise, --status-down on error
  const statusDot: 'primary' | 'unknown' | 'down' =
    responseError ? 'down' : current ? 'primary' : 'unknown'

  const hasData = !isLoading && resp?.data != null && current != null
  const contentOpacity = isFetching && hasData ? 0.6 : 1
  // ...
}
```

**PanelShell usage pattern** (CalendarPanel.tsx lines 578-587):
```typescript
return (
  <PanelShell
    name="WEATHER"
    Icon={Cloud}
    refreshLabel="Refresh WEATHER"
    isLoading={isLoading}
    isFetching={isFetching}
    onRefresh={() => refetch()}
    lastFetchedAt={lastFetchedAt}
    statusDot={statusDot}
  >
    {/* state machine children */}
  </PanelShell>
)
```

**7-state machine pattern** (CalendarPanel.tsx lines 588-726 — condensed):
```typescript
{isLoading ? (
  <WeatherSkeleton />
) : (
  <div style={{ display: 'flex', flexDirection: 'column', height: '100%',
                transition: 'opacity 150ms ease-out', opacity: contentOpacity }}>
    {(isError || responseError) ? (
      <ErrorBlock onRetry={() => refetch()} />
    ) : !current ? (
      // State: empty / no data yet
      null
    ) : (
      // State: populated — current conditions + hi/lo + hourly strip
      <ScrollArea aria-label="Weather forecast" style={{ flex: 1, minHeight: 0 }}>
        {/* content */}
      </ScrollArea>
    )}
  </div>
)}
```

**ErrorBlock pattern** (CalendarPanel.tsx lines 155-196):
```typescript
function ErrorBlock({ onRetry }: { onRetry: () => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
                  justifyContent: 'center', gap: 'var(--space-2)',
                  textAlign: 'center', height: '100%' }}>
      <AlertCircle
        style={{ width: '16px', height: '16px', color: 'var(--status-down)', flexShrink: 0 }}
        aria-hidden="true"
      />
      <p style={{ fontSize: 'var(--text-body)', fontWeight: 400,
                  color: 'var(--foreground)', margin: 0 }}>
        Could not load WEATHER
      </p>
      <p style={{ fontSize: 'var(--text-label)', color: 'var(--muted-foreground)', margin: 0 }}>
        Check network connection, then retry.
      </p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Retry Connection
      </Button>
    </div>
  )
}
```

---

### `client/src/components/panels/QuickLinksPanel.tsx` (component, config-driven render)

**Analog:** `client/src/components/panels/AgentsPanel.tsx`

**Imports pattern** (AgentsPanel.tsx lines 17-26 adapted):
```typescript
import { Link, AlertCircle } from 'lucide-react'
import { useConfig } from '@/lib/api'
import { PanelShell } from './PanelShell'
import { QuickLinksSkeleton } from './PanelSkeletons'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
// already installed: client/src/components/ui/tooltip.tsx
```

**Main component pattern** (AgentsPanel.tsx lines 359-430 — adapted):
```typescript
export function QuickLinksPanel() {
  const { data: config, isLoading, isError, refetch } = useConfig()

  const links = config?.quickLinks ?? []
  // No lastFetchedAt — config is static; no statusDot polling needed
  const statusDot: 'primary' | 'unknown' = links.length > 0 ? 'primary' : 'unknown'

  return (
    <PanelShell
      name="QUICK LINKS"
      Icon={Link}
      refreshLabel="Refresh QUICK LINKS"
      isLoading={isLoading}
      onRefresh={() => refetch()}
      lastFetchedAt={null}
      statusDot={statusDot}
    >
      {isLoading ? (
        <QuickLinksSkeleton />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          {(isError || !config) ? (
            <ErrorBlock onRetry={() => refetch()} />
          ) : links.length === 0 ? (
            <EmptyBlock />    // D-13: helpful hint with config path + shape
          ) : (
            // State: populated — 4-column icon grid
            <div role="list" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)',
                                      gap: 'var(--space-2)' }}>
              {links.map((link) => <LinkTile key={link.url} link={link} />)}
            </div>
          )}
        </div>
      )}
    </PanelShell>
  )
}
```

**EmptyBlock pattern** (AgentsPanel.tsx lines 316-355 — adapted for D-13 hint):
```typescript
function EmptyBlock() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
                  justifyContent: 'center', gap: 'var(--space-2)',
                  textAlign: 'center', height: '100%' }}>
      <Link
        style={{ width: '16px', height: '16px', color: 'var(--muted-foreground)',
                 flexShrink: 0 }}
        aria-hidden="true"
      />
      <p style={{ fontSize: 'var(--text-body)', fontWeight: 400,
                  color: 'var(--foreground)', margin: 0 }}>
        No quick links configured
      </p>
      <p style={{ fontSize: 'var(--text-label)', color: 'var(--muted-foreground)',
                  margin: 0, maxWidth: '200px' }}>
        Add links to ~/.config/dailydash/config.json as
        {' '}{"{ label, url, icon? }"}
      </p>
    </div>
  )
}
```

**URL scheme dispatch pattern** (D-09 — inline in LinkTile):
```typescript
const isWebUrl = (url: string) => /^https?:\/\//i.test(url)

function LinkTile({ link }: { link: QuickLink }) {
  const web = isWebUrl(link.url)
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <a
          href={link.url}
          {...(web ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          // No window.open — bare href lets macOS protocol handler dispatch app links
          aria-label={link.label}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center',
                   width: '100%', aspectRatio: '1', borderRadius: 'var(--radius-sm)',
                   textDecoration: 'none', background: 'var(--muted)',
                   transition: 'background 120ms ease-out' }}
        >
          {/* icon resolution: Lucide config icon > favicon img > Monogram */}
        </a>
      </TooltipTrigger>
      <TooltipContent>{link.label}</TooltipContent>
    </Tooltip>
  )
}
```

---

### `client/src/components/layout/DashboardGrid.tsx` — branch dispatch extension (modification)

**Analog:** `DashboardGrid.tsx` itself (lines 102-127)

**Existing if-chain pattern to extend** (DashboardGrid.tsx lines 102-128):
```typescript
// ADD two new imports at top of file:
import { WeatherPanel } from '@/components/panels/WeatherPanel'
import { QuickLinksPanel } from '@/components/panels/QuickLinksPanel'

// EXTEND the if-chain (insert before the final else):
} : panel.id === 'calendar' ? (
  <CalendarPanel />
) : panel.id === 'weather' ? (
  // WeatherPanel manages its own PanelShell with live props — same pattern.
  <WeatherPanel />
) : panel.id === 'quicklinks' ? (
  // QuickLinksPanel manages its own PanelShell — same pattern.
  <QuickLinksPanel />
) : (
  <PanelShell
    name={panel.label}
    Icon={Icon}
    isLoading={isLoading}
  >
    {SkeletonComponent ? <SkeletonComponent /> : null}
  </PanelShell>
)}
```

---

### `server/config/schemas.ts` — Zod URL validation relax (modification)

**Analog:** `server/config/schemas.ts` itself (lines 1-31)

**Current validator to replace** (schemas.ts lines 6-9):
```typescript
// BEFORE (rejects spotify://, discord://, obsidian://)
url: z.string().url(),
```

**New validator** (D-10):
```typescript
// AFTER — accepts any non-empty URI including custom app schemes
url: z.string().min(1),
```

Full context (schemas.ts lines 3-11):
```typescript
export const AppConfigSchema = z.object({
  quickLinks: z
    .array(
      z.object({
        label: z.string(),
        url: z.string().min(1),   // CHANGED: was z.string().url()
        icon: z.string().optional(),
      }),
    )
    .default([]),
  // ... rest unchanged
```

---

## Shared Patterns

### CSS-Variable Design Tokens (enforced — no hex, no Tailwind color utilities)
**Source:** `client/src/components/panels/CalendarPanel.tsx`, `AgentsPanel.tsx`
**Apply to:** WeatherPanel.tsx, QuickLinksPanel.tsx (all styling)

```typescript
// All color references MUST use these forms — no hex, no bg-blue-500 etc.
color: 'var(--foreground)'
color: 'var(--muted-foreground)'
background: 'var(--muted)'
background: 'var(--accent)'
background: 'var(--card)'
color: 'var(--status-down)'
color: 'var(--status-unknown)'
color: 'var(--primary)'
border: '1px solid var(--border)'
// Color-mix is allowed:
background: 'color-mix(in oklch, var(--primary) 10%, transparent)'
```

### PanelShell Props Contract
**Source:** `client/src/components/panels/PanelShell.tsx` lines 18-53
**Apply to:** All new panel components (WeatherPanel, QuickLinksPanel)

```typescript
// Required for all new panels:
<PanelShell
  name="PANEL NAME"          // ALL CAPS string (PanelShell uppercases via textTransform)
  Icon={LucideIconComponent} // from ICON_MAP / lucide-react
  refreshLabel="Refresh PANEL NAME"
  isLoading={isLoading}
  isFetching={isFetching}    // drives RefreshCw spin animation
  onRefresh={() => refetch()}
  lastFetchedAt={lastFetchedAt}   // ISO 8601 or null
  statusDot={statusDot}      // 'up'|'down'|'paused'|'unknown'|'primary'
>
```

### PanelResponse Envelope
**Source:** `server/providers/types.ts` lines 29-36
**Apply to:** `server/routes/weather.ts`, `WeatherPanelResponse` interface in api.ts

```typescript
export interface PanelResponse<TData> {
  data: TData | null
  lastFetchedAt: string | null  // ISO 8601
  error: string | null
}
```

### TanStack Query Hook Shape
**Source:** `client/src/lib/api.ts` lines 614-637 (useCalendar)
**Apply to:** `useWeather` in api.ts

```typescript
// Canonical hook shape — copy this for useWeather:
export function useCalendar() {
  return useQuery({
    queryKey: ['calendar'],
    queryFn: fetchCalendar,
    refetchInterval: 600_000,
    staleTime: 590_000,
  })
}
// staleTime = refetchInterval - 10_000 (prevents redundant background fetches)
```

### Fade-on-Refresh Opacity Pattern
**Source:** `client/src/components/panels/AgentsPanel.tsx` lines 366-370
**Apply to:** WeatherPanel.tsx content wrapper

```typescript
const hasData = !isLoading && resp?.data != null && {relevantField} != null
const contentOpacity = isFetching && hasData ? 0.6 : 1
// ...
<div style={{ transition: 'opacity 150ms ease-out', opacity: contentOpacity }}>
```

### Route File Structure
**Source:** `server/routes/calendar.ts` lines 1-25
**Apply to:** `server/routes/weather.ts`, `server/routes/config.ts`

```typescript
import { Hono } from 'hono'
import type { PanelResponse } from '../providers/types.js'
import type { SomeData } from '../providers/some.js'
import { someProvider } from '../providers/some.js'

export const someRoute = new Hono()

someRoute.get('/endpoint', async (c) => {
  const response: PanelResponse<SomeData> = { data: null, lastFetchedAt: null, error: null }
  try {
    const data = await someProvider.getOrFetch(TTL_MS)
    response.data = data
    response.lastFetchedAt = someProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }
  return c.json(response)
})
```

---

## No Analog Found

All 9 files have analogs. No gaps.

---

## config.json Seeding Note

**File:** `~/.config/dailydash/config.json` (user's local file — not in repo)
**Role:** data seed (one-time setup)

The 8 seeded quick links (D-12) must be written with `url: z.string().min(1)` valid values:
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
The seeding instruction belongs in the plan (wave that modifies schemas.ts should also document or emit this seed). The planner must also include the `location: {}` field if not present.

---

## Metadata

**Analog search scope:** `server/providers/`, `server/routes/`, `server/config/`, `server/app.ts`, `client/src/lib/api.ts`, `client/src/components/panels/`, `client/src/components/layout/`
**Files scanned:** 12 (calendar.ts provider, calendar.ts route, notes.ts route, app.ts, api.ts, CalendarPanel.tsx, AgentsPanel.tsx, PanelShell.tsx, DashboardGrid.tsx, schemas.ts, providers/types.ts, CONTEXT.md + RESEARCH.md upstream)
**Pattern extraction date:** 2026-06-17
