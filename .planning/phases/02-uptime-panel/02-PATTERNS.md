# Phase 2: Uptime Panel - Pattern Map

**Mapped:** 2026-06-13
**Files analyzed:** 10 new/modified files
**Analogs found:** 10 / 10

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `server/providers/uptime.ts` | provider/service | request-response + cache | `server/providers/types.ts` (contract) | contract-impl (new pattern class) |
| `server/routes/uptime.ts` | route | request-response | `server/routes/load.ts` | exact-role |
| `server/app.ts` | config | — | `server/app.ts` (existing) | modify-in-place |
| `client/src/lib/api.ts` | hook/fetcher | request-response | `client/src/lib/api.ts` (existing) | modify-in-place |
| `client/src/components/panels/UptimePanel.tsx` | component | request-response | `client/src/components/panels/PanelShell.tsx` | role-match |
| `client/src/components/panels/PanelShell.tsx` | component | — | `client/src/components/panels/PanelShell.tsx` (existing) | modify-in-place |
| `client/src/components/layout/DashboardGrid.tsx` | component/layout | — | `client/src/components/layout/DashboardGrid.tsx` (existing) | modify-in-place |
| `client/src/lib/format.ts` | utility | transform | `client/src/lib/utils.ts` | role-match |
| `server/providers/uptime.test.ts` | test | — | `server/routes/load.test.ts` | exact-role |
| `server/routes/uptime.test.ts` | test | — | `server/routes/load.test.ts` | exact-role |
| `client/src/components/panels/UptimePanel.test.tsx` | test | — | `client/src/components/layout/DashboardGrid.test.tsx` | role-match |
| `client/src/lib/format.test.ts` | test | — | `client/src/components/layout/DashboardGrid.test.tsx` | role-match |

---

## Pattern Assignments

### `server/providers/uptime.ts` (provider/service, request-response + in-memory cache)

**Analog:** `server/providers/types.ts` (the contract this class implements)
**Also reference:** `server/config/loader.ts` for `loadSecrets()` call pattern

**Contract to implement** (`server/providers/types.ts`, lines 5–36):
```typescript
export interface PanelProvider<TData> {
  readonly id: string
  fetch(): Promise<TData>
  getOrFetch(maxAgeMs: number): Promise<TData>
  lastFetchedAt: Date | null
}

export interface PanelResponse<TData> {
  data: TData | null
  lastFetchedAt: string | null  // ISO 8601
  error: string | null
}
```

**Secrets loading pattern** (`server/config/loader.ts`, lines 42–47):
```typescript
export function loadSecrets(): SecretsConfig {
  ensureConfigDir()
  const secretsPath = join(getConfigDir(), 'secrets.json')
  const raw = readJsonFile(secretsPath, {})
  return SecretsConfigSchema.parse(raw)
}
```

**Key field already in schema** (`server/config/schemas.ts`, line 25):
```typescript
export const SecretsConfigSchema = z.object({
  uptimeRobotApiKey: z.string().min(1).optional(),
  // ...
})
```

**Provider implementation skeleton** (from 02-RESEARCH.md Pattern 1 — adapt to real contract):
```typescript
// server/providers/uptime.ts
import type { PanelProvider, PanelResponse } from './types.js'
import { loadSecrets } from '../config/loader.js'

export class UptimeProvider implements PanelProvider<UptimeData> {
  readonly id = 'uptime'
  lastFetchedAt: Date | null = null
  private cache: UptimeData | null = null

  async fetch(): Promise<UptimeData> { /* POST to UptimeRobot */ }

  async getOrFetch(maxAgeMs: number): Promise<UptimeData> {
    const now = Date.now()
    if (this.cache && this.lastFetchedAt && (now - this.lastFetchedAt.getTime()) < maxAgeMs) {
      return this.cache
    }
    return this.fetch()
  }
}

// CRITICAL: singleton export — never re-instantiate per request or cache is lost
export const uptimeProvider = new UptimeProvider()
```

**ESM import path convention** (from `server/routes/load.ts`, line 1–5): All server imports use `.js` extension even on `.ts` source files:
```typescript
import { Hono } from 'hono'
import { AppStateSchema } from '../config/schemas.js'
import { CONFIG_PATH } from '../config/loader.js'
```

---

### `server/routes/uptime.ts` (route, request-response)

**Analog:** `server/routes/load.ts` (lines 1–25) — exact pattern for a named Hono route export

**Route structure pattern** (`server/routes/load.ts`, lines 1–25):
```typescript
import { Hono } from 'hono'
// ... other imports with .js extensions

export const loadRoute = new Hono()

loadRoute.get('/load', async (c) => {
  // ... handler body
  return c.json({ lastOpenedAt: prevLastOpenedAt })
})
```

**PanelResponse envelope** — every panel route returns this shape (from `server/providers/types.ts`, lines 29–36):
```typescript
export interface PanelResponse<TData> {
  data: TData | null
  lastFetchedAt: string | null  // ISO 8601
  error: string | null
}
```

**Error handling pattern for panel routes** — wrap provider call in try/catch, populate response envelope (from 02-RESEARCH.md Pattern 2):
```typescript
export const uptimeRoute = new Hono()

uptimeRoute.get('/uptime', async (c) => {
  const lastOpenedAt = c.req.query('lastOpenedAt') ?? null

  const response: PanelResponse<UptimeData> = {
    data: null,
    lastFetchedAt: null,
    error: null,
  }

  try {
    const data = await uptimeProvider.getOrFetch(60_000)
    response.data = { ...data, lastOpenedAt }
    response.lastFetchedAt = uptimeProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }

  return c.json(response)
})
```

---

### `server/app.ts` (MODIFY existing — add route registration)

**File to modify:** `server/app.ts`

**Current registration pattern** (`server/app.ts`, lines 1–15):
```typescript
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { loadRoute } from './routes/load.js'
import { statusRoute } from './routes/status.js'

export const app = new Hono()

app.use(logger())
app.use('/api/*', cors({ origin: 'http://localhost:5173' }))

app.route('/api', loadRoute)
app.route('/api', statusRoute)
```

**Pattern to follow — add one import and one `app.route` call:**
```typescript
import { uptimeRoute } from './routes/uptime.js'
// ...
app.route('/api', uptimeRoute)
```

---

### `client/src/lib/api.ts` (MODIFY existing — add useUptime hook)

**File to modify:** `client/src/lib/api.ts`

**Existing hook pattern** (`client/src/lib/api.ts`, lines 1–39) — copy the `useDashboardLoad` shape:
```typescript
import { useQuery } from '@tanstack/react-query'

export interface LoadResponse {
  lastOpenedAt: string | null
}

export async function fetchLoad(): Promise<LoadResponse> {
  const res = await fetch('/api/load')
  if (!res.ok) {
    throw new Error(`Failed to load dashboard state: ${res.status} ${res.statusText}`)
  }
  return res.json() as Promise<LoadResponse>
}

export function useDashboardLoad() {
  return useQuery({
    queryKey: ['dashboard-load'],
    queryFn: fetchLoad,
    staleTime: Infinity,
  })
}
```

**New hook to add** — same structure but with `refetchInterval` and `lastOpenedAt` from Zustand:
```typescript
import { useUIStore } from '@/store/ui-state'

export function useUptime() {
  const lastOpenedAt = useUIStore((s) => s.lastOpenedAt)

  return useQuery({
    queryKey: ['uptime', lastOpenedAt],
    queryFn: async () => {
      const params = lastOpenedAt
        ? `?lastOpenedAt=${encodeURIComponent(lastOpenedAt)}`
        : ''
      const res = await fetch(`/api/uptime${params}`)
      if (!res.ok) throw new Error(`Uptime fetch failed: ${res.status}`)
      return res.json()
    },
    refetchInterval: 60_000,
    staleTime: 55_000,
  })
}
```

**Zustand store shape** (`client/src/store/ui-state.ts`, lines 1–21) — `useUIStore` is already defined:
```typescript
export const useUIStore = create<UIState>((set) => ({
  lastOpenedAt: null,
  setLastOpenedAt: (ts) => set({ lastOpenedAt: ts }),
}))
```

---

### `client/src/components/panels/UptimePanel.tsx` (NEW component)

**Analog:** `client/src/components/panels/PanelShell.tsx` — for shell usage and inline-style CSS variable conventions

**PanelShell usage pattern** (`client/src/components/layout/DashboardGrid.tsx`, lines 97–103):
```typescript
<PanelShell
  name={panel.label}
  Icon={Icon}
  isLoading={isLoading}
>
  {SkeletonComponent ? <SkeletonComponent /> : null}
</PanelShell>
```

**Inline style CSS variable pattern** (`client/src/components/panels/PanelShell.tsx`, lines 36–50) — ALL colors via CSS custom properties, no hex:
```typescript
<Card
  style={{
    border: '1px solid var(--border)',
    background: 'var(--card)',
    boxShadow: 'var(--shadow-panel)',
    borderRadius: 'var(--radius)',
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
  }}
>
```

**Status token set** (`client/src/index.css`, lines 29–33) — use these vars for dots/badges:
```css
--status-up: oklch(0.70 0.18 145);
--status-down: oklch(0.60 0.22 25);
--status-paused: oklch(0.75 0.18 75);
--status-unknown: oklch(0.60 0.02 264);
```

**Motion contract** — DO NOT conditionally unmount on refetch. Pass `isFetching` as prop; keep content visible with `opacity: 0.6` during background refresh. Use `isLoading` (initial load only, no data) to show skeleton.

**TanStack Query state destructuring** (per 02-RESEARCH.md + standard v5 pattern):
```typescript
const { data, isLoading, isFetching, isError, error, refetch } = useUptime()
```

---

### `client/src/components/panels/PanelShell.tsx` (MODIFY existing — additive props)

**File to modify:** `client/src/components/panels/PanelShell.tsx`

**Current props interface** (`client/src/components/panels/PanelShell.tsx`, lines 16–27):
```typescript
interface PanelShellProps {
  name: string
  Icon: LucideIcon
  refreshLabel?: string
  children: React.ReactNode
  isLoading?: boolean
}
```

**Props to ADD (all optional — no breaking change to existing callers):**
```typescript
interface PanelShellProps {
  // ... existing props unchanged ...
  isFetching?: boolean          // drives RefreshIcon spin during background refetch
  onRefresh?: () => void        // connected to the refresh button onClick
  lastFetchedAt?: string | null // ISO string → "Updated Nm ago" in caption row
  statusDot?: 'up' | 'down' | 'paused' | 'unknown'  // caption row dot color
}
```

**Refresh button current implementation** (`client/src/components/panels/PanelShell.tsx`, lines 91–119):
```typescript
<button
  aria-label={refreshLabel ?? `Refresh ${name}`}
  style={{ /* existing */ }}
  onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary)' }}
  onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--muted-foreground)' }}
>
  <RefreshCw style={{ width: '14px', height: '14px' }} aria-hidden="true" />
</button>
```
Add `onClick={onRefresh}` and spin animation when `isFetching` is true.

**Caption row current implementation** (`client/src/components/panels/PanelShell.tsx`, lines 134–166):
```typescript
<span style={{ fontSize: 'var(--text-label)', color: 'var(--muted-foreground)' }}>
  Updated just now
</span>
<span
  aria-label="Status: unknown"
  style={{
    display: 'inline-block',
    width: '6px',
    height: '6px',
    borderRadius: 'var(--radius-full)',
    background: 'var(--status-unknown)',
  }}
/>
```
Replace hard-coded "Updated just now" with `formatLastUpdated(lastFetchedAt)`, and drive dot `background` from the `statusDot` prop.

---

### `client/src/components/layout/DashboardGrid.tsx` (MODIFY existing)

**File to modify:** `client/src/components/layout/DashboardGrid.tsx`

**Current uptime slot rendering** (`client/src/components/layout/DashboardGrid.tsx`, lines 80–108) — the grid maps PANEL_REGISTRY and renders `PanelShell` with the skeleton. Replace the skeleton for panel id `'uptime'` with `<UptimePanel />` which handles its own states internally:
```typescript
// Current pattern for all panels:
<PanelShell name={panel.label} Icon={Icon} isLoading={isLoading}>
  {SkeletonComponent ? <SkeletonComponent /> : null}
</PanelShell>
```
For `panel.id === 'uptime'`, render `<UptimePanel />` instead of the generic shell+skeleton. `UptimePanel` wraps its own `PanelShell` call with the live props (`onRefresh`, `isFetching`, `lastFetchedAt`, `statusDot`).

**Motion wrapper** stays unchanged — `PanelMotionWrapper` from `DashboardShell.tsx` (lines 89–124) must remain the outer wrapper:
```typescript
<PanelMotionWrapper key={panel.id} className={panelClass} ...>
  {/* UptimePanel or generic PanelShell+skeleton */}
</PanelMotionWrapper>
```

---

### `client/src/lib/format.ts` (NEW utility)

**Analog:** `client/src/lib/utils.ts` (utility file in same directory)

**Utility file pattern** (`client/src/lib/utils.ts`) — plain TypeScript exports, no framework deps:
```typescript
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```

**Functions to implement** (from 02-RESEARCH.md Pattern 6):
```typescript
/** Format seconds into "N min" or "Nh Nm" per UI-SPEC Copywriting Contract */
export function formatDuration(seconds: number): string

/** Format recovery time as 12-hour, no leading zero, no :00 if on the hour */
export function formatRecoveryTime(unixSeconds: number): string

/** Format "Updated Nm ago" or "Updated just now" from ISO timestamp */
export function formatLastUpdated(isoString: string | null): string
```

---

## Test File Patterns

### `server/providers/uptime.test.ts` (NEW — unit tests for provider)

**Analog:** `server/config/loader.test.ts` — same temp-dir + env-override harness

**Full test harness** (`server/config/loader.test.ts`, lines 1–21):
```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let tempDir: string

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempDir
})

afterEach(() => {
  delete process.env.DAILYDASH_CONFIG_DIR
  rmSync(tempDir, { recursive: true, force: true })
})
```

**Fetch mocking** — for provider tests add `vi.stubGlobal('fetch', vi.fn())` per test (per 02-RESEARCH.md test pattern):
```typescript
import { vi } from 'vitest'

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-uptime-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempDir
  vi.resetModules()
})

afterEach(() => {
  delete process.env.DAILYDASH_CONFIG_DIR
  rmSync(tempDir, { recursive: true, force: true })
  vi.resetModules()
})

it('calls UptimeRobot API with correct params', async () => {
  const mockFetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ stat: 'ok', monitors: [], pagination: {} }),
  })
  vi.stubGlobal('fetch', mockFetch)
  // ... test body
})
```

**Dynamic import pattern** (`server/routes/load.test.ts`, lines 28–33) — import after env is set:
```typescript
async function callLoadRoute() {
  // Dynamically import the app after env is set so CONFIG_PATH resolves to tempDir
  const { app } = await import('../app.js')
  const req = new Request('http://localhost/api/load')
  const res = await app.fetch(req)
  return res.json()
}
```

---

### `server/routes/uptime.test.ts` (NEW — integration tests for route)

**Analog:** `server/routes/load.test.ts` (lines 1–139) — complete model to copy

**Key pattern — `vi.resetModules()` ensures module cache is cleared** (`server/routes/load.test.ts`, lines 15–26):
```typescript
beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-load-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempDir
  vi.resetModules()  // <-- CRITICAL: clears module cache so CONFIG_PATH re-resolves
})

afterEach(() => {
  delete process.env.DAILYDASH_CONFIG_DIR
  rmSync(tempDir, { recursive: true, force: true })
  vi.resetModules()
})
```

**PanelResponse envelope shape assertion** — verify route returns `{ data, lastFetchedAt, error }`:
```typescript
const body = await callUptimeRoute()
expect(body).toHaveProperty('data')
expect(body).toHaveProperty('lastFetchedAt')
expect(body).toHaveProperty('error')
```

**Secret leakage guard pattern** (`server/routes/load.test.ts`, lines 101–129) — verify API key never leaks into response JSON. Adapt for uptime route:
```typescript
const serialized = JSON.stringify(body)
expect(serialized).not.toContain('ur-abc123')  // the test key value
```

---

### `client/src/components/panels/UptimePanel.test.tsx` (NEW — component tests)

**Analog:** `client/src/components/layout/DashboardGrid.test.tsx` (lines 1–40)

**Full test file pattern** (`client/src/components/layout/DashboardGrid.test.tsx`):
```typescript
import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { DashboardGrid } from './DashboardGrid'

describe('DashboardGrid', () => {
  it('renders all 7 named panel headings', () => {
    render(<DashboardGrid />)
    expect(screen.getByRole('heading', { name: /uptime/i })).toBeInTheDocument()
  })
  // ...
})
```

**For UptimePanel** — wrap with `QueryProvider` (or mock `useUptime`) when testing state branches. Test by passing mock query state, not by calling the real hook. Use `@testing-library/user-event` for the refresh button click test.

---

### `client/src/lib/format.test.ts` (NEW — utility unit tests)

**Analog:** `client/src/components/layout/DashboardGrid.test.tsx` — jsdom environment, same import style

**Pattern:** Pure unit tests, no render needed:
```typescript
import { describe, it, expect } from 'vitest'
import { formatDuration, formatRecoveryTime, formatLastUpdated } from './format'

describe('formatDuration', () => {
  it('formats < 60 min as "N min"', () => {
    expect(formatDuration(22 * 60)).toBe('22 min')
  })
  it('formats >= 60 min as "Nh Nm"', () => {
    expect(formatDuration(72 * 60)).toBe('1h 12m')
  })
})
```

---

## Shared Patterns

### PanelProvider Contract
**Source:** `server/providers/types.ts` (lines 5–36)
**Apply to:** `server/providers/uptime.ts`
The `UptimeProvider` class MUST implement every member: `id`, `fetch()`, `getOrFetch(maxAgeMs)`, `lastFetchedAt`. The route never calls `fetch()` directly — always `getOrFetch(60_000)`.

### ESM `.js` Import Extensions
**Source:** `server/routes/load.ts` (lines 1–5), `server/config/loader.ts` (lines 1–9)
**Apply to:** All new server files
Server TypeScript uses `.js` extension in all import paths even when the source file is `.ts`:
```typescript
import { loadSecrets } from '../config/loader.js'
import type { PanelProvider } from './types.js'
```

### CSS Custom Properties — No Hardcoded Colors
**Source:** `client/src/components/panels/PanelShell.tsx` (lines 36–170), `client/src/index.css`
**Apply to:** `UptimePanel.tsx`, `PanelShell.tsx` modifications
Every color, spacing, radius, and shadow value must use a CSS variable (`var(--status-down)`, `var(--space-2)`, `var(--radius-sm)`). No hex values, no Tailwind color utilities directly — the design tokens in `index.css` are the single source of truth.

### Framer Motion — Prop-Based State, Never Conditional Unmount
**Source:** `client/src/components/layout/DashboardGrid.tsx` (lines 6–9, comment), `client/src/components/layout/DashboardShell.tsx`
**Apply to:** `UptimePanel.tsx`, `DashboardGrid.tsx` modifications
Pass `isLoading`/`isFetching` as props to panel components. Never conditionally unmount `PanelShell` or `PanelMotionWrapper` based on query state — this replays the entrance animation on every refetch (Pitfall 4).

### Test Isolation — DAILYDASH_CONFIG_DIR Override
**Source:** `server/config/loader.test.ts` (lines 13–21), `server/routes/load.test.ts` (lines 15–26)
**Apply to:** `server/providers/uptime.test.ts`, `server/routes/uptime.test.ts`
Always set `process.env.DAILYDASH_CONFIG_DIR = tempDir` before any import that reaches `loadSecrets()` or `loadConfig()`. Always call `vi.resetModules()` in both `beforeEach` and `afterEach`. Use `mkdtempSync` for temp dirs, never write to `~/.config/dailydash` in tests.

### Module Cache — Dynamic Import After Env Set
**Source:** `server/routes/load.test.ts` (lines 28–34)
**Apply to:** `server/routes/uptime.test.ts`
Import the `app` (or the route/provider module under test) dynamically inside the test/helper function, *after* `process.env.DAILYDASH_CONFIG_DIR` is set. Static imports at the top of the test file bypass the env override.

### Vitest Test Environments
**Source:** `vitest.config.ts` (lines 16–21)
**Apply to:** All new test files
Server tests auto-run in `node` environment; client tests auto-run in `jsdom`. No per-file environment annotation needed — the glob patterns in `vitest.config.ts` handle this. Just place files in the correct directory.

---

## No Analog Found

All Phase 2 files have close analogs in the Phase 1 codebase. No files require the planner to fall back to RESEARCH.md patterns alone — though RESEARCH.md's digest algorithm (Pattern 5) and status-mapping function have no direct codebase analog and must be implemented from the research document.

| Logic | Reason | Reference |
|---|---|---|
| `buildDigest()` algorithm | No event-log processing exists in Phase 1 | 02-RESEARCH.md Pattern 5 |
| `toDisplayStatus()` code mapping | No UptimeRobot status codes exist in Phase 1 | 02-RESEARCH.md Monitor Status Codes section |
| `STATUS_PRIORITY` sort map | No backend data-sort logic exists yet | 02-RESEARCH.md Pattern — Monitor Sort |
| Badge `color-mix()` style override | No shadcn Badge customization in Phase 1 | 02-UI-SPEC.md § Status Badge |

---

## Metadata

**Analog search scope:** `server/providers/`, `server/routes/`, `server/config/`, `client/src/components/panels/`, `client/src/components/layout/`, `client/src/lib/`, `client/src/store/`, `client/src/providers/`
**Files scanned:** 18 source files + 3 test files
**Pattern extraction date:** 2026-06-13
