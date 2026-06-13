# Phase 1: Foundation & Design System — Research

**Researched:** 2026-06-12
**Domain:** Monorepo scaffold, BFF architecture, Tailwind v4 + shadcn/ui, design-system setup, file-based config/secrets, Framer Motion 12 stagger
**Confidence:** HIGH (all critical claims verified via official docs and npm registry)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Mission-control aesthetic — cooler tones, sharper contrast, technical/data-dense.
- **D-02:** Accent = cool blue/indigo. Uptime status colors (green/red/amber) are reserved and independent.
- **D-03:** Panel density is compact and dense — 8px inner padding, 28px row height, 36px panel header height.
- **D-04:** Dark-first authoring. OS `prefers-color-scheme` is the sole switch. No manual toggle, no `.dark` class.
- **D-05:** Bento grid, varied panel sizes — no single hero, prominence from balance.
- **D-06:** No scroll — all 7 panels fit one viewport (100dvh).
- **D-07:** 3-column grid on desktop.
- **D-08:** Motion is subtle/quick — 150–250ms.
- **D-09:** Entrance animation replays every dashboard open (per-mount). Data refreshes must NOT re-trigger entrance.
- **D-10:** Shimmer skeletons for loading states. CSS `@keyframes shimmer` for the gradient (not Framer Motion).
- **D-11:** Secrets in `~/.config/dailydash/secrets.json` (plain file). OVERRIDES CLAUDE.md keyring-node recommendation.
- **D-12:** JSON state (`~/.config/dailydash/state.json`) for Phase 1. DO NOT install better-sqlite3/Drizzle. OVERRIDES CLAUDE.md.
- **D-13:** Split config — non-secret prefs in `~/.config/dailydash/config.json`; keys/tokens in `secrets.json`.
- **D-14:** All 7 panel slots render their real titled header + representative shimmer skeleton as placeholder.

### Claude's Discretion

- Provider contract interface shape (method signatures, fetch/cache/refresh surface).
- Exact responsive breakpoints and how 3 columns collapse.
- Single start command implementation (concurrently running Vite + Hono).
- Specific token hex values — authored dark-first per D-04; deeper visual specifics in 01-UI-SPEC.md.

### Deferred Ideas (OUT OF SCOPE)

- SQLite + Drizzle persistence layer — deferred to Phase 2.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| FND-01 | User can launch dailydash locally and open it in a browser as one cohesive dashboard | Walking skeleton: single `npm run dev` command via `concurrently` running Vite + Hono; Vite proxy forwards `/api/*` to Hono |
| FND-02 | All third-party API calls proxied through local backend — API keys never reach browser | Vite `server.proxy` in dev + Hono BFF architecture; browser-side code has no direct fetch to external APIs |
| FND-03 | API keys and OAuth tokens stored locally, excluded from version control | File-based secrets at `~/.config/dailydash/secrets.json`, outside repo tree; `.gitignore` covers the repo; `config/` dir is outside repo entirely |
| FND-04 | User configures panels via a local config file read at startup | Hono reads `~/.config/dailydash/config.json` at startup; Zod v4 validates shape; config injected into context |
| FND-05 | dailydash records when it was last opened and persists across restarts | Atomic JSON write to `~/.config/dailydash/state.json` from a Hono route hit on load; `write-file-atomic` or native temp+rename pattern |
| UX-04 | Dark mode respecting OS `prefers-color-scheme` | Tailwind v4 default dark mode is media-query based; CSS custom properties in `:root`, overridden under `@media (prefers-color-scheme: light)` |
| UX-05 | All panels in one polished, cohesive layout | CSS Grid bento layout with 3 columns; 100dvh; shadcn Card components; all tokens in src/index.css |
| UX-08 | Shared design system — color tokens, typography, spacing, component primitives, motion language | shadcn/ui CLI-installed; Tailwind v4 `@theme inline`; Framer Motion 12 stagger; shimmer CSS keyframes |
</phase_requirements>

---

## Summary

Phase 1 is a greenfield walking-skeleton that establishes every layer subsequent phases consume: a Hono + Vite monorepo wired together with `concurrently`, file-based secrets/config loaded at backend startup, a deliberate Tailwind v4 + shadcn/ui design system with pure CSS-variable dark/light theming, a 7-panel bento grid shell, and a Framer Motion 12 staggered entrance. No database touches this phase — all persistence is JSON file reads/writes.

The three areas with the most implementation nuance are: (1) shadcn/ui's default CSS structure uses a `.dark` class which must be replaced with a `@media (prefers-color-scheme: light)` override pattern to satisfy D-04; (2) TypeScript 6 changed nine defaults at once (strict: true, module: esnext, types: [], etc.) requiring explicit tsconfig values that Vite's scaffold may not emit; (3) Framer Motion entrance animations replay on mount but data-refresh state changes must not re-mount the panel wrapper, requiring careful component boundary design.

The thinnest end-to-end walking skeleton is: Hono `GET /api/status` returning `{ok:true}` + one `readFileSync` of state.json + a React page that calls that endpoint via TanStack Query and renders the 7 shimmer panels with the theme applied. That slice proves the full architecture without any real external API.

**Primary recommendation:** Follow the eight research areas in order — bootstrap → Tailwind/shadcn → CSS tokens/dark mode → config loader → lastOpenedAt persistence → provider contract → Framer Motion → walking skeleton test. Each step's output is consumed by the next.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Secrets loading (API keys, refresh tokens) | API / Backend (Hono) | — | Secrets must never touch the browser; Hono reads `secrets.json` at startup and exposes them only via server-side logic |
| Config loading (panel settings, quick links) | API / Backend (Hono) | — | Config is read at startup, available to all routes, injected via Hono context |
| lastOpenedAt persistence | API / Backend (Hono) | — | Server-side write to `state.json` on a GET `/api/load` call; survives process restart |
| Design token CSS variables | Browser / Client | — | CSS custom properties in `src/index.css` consumed directly by React components |
| Dark/light theme switching | Browser / Client | — | Pure CSS `@media (prefers-color-scheme: light)` — zero JS involved |
| Panel grid layout | Browser / Client | — | CSS Grid in React wrapper component |
| Entrance stagger animation | Browser / Client | — | Framer Motion in React component tree |
| Shimmer skeleton loading | Browser / Client | — | CSS `@keyframes shimmer` + shadcn Skeleton component |
| Provider contract interface | API / Backend (Hono) | Browser / Client | TypeScript interface defined once; Hono routes implement it server-side; React panels consume shape via TanStack Query |
| Proxy (dev only) | CDN / Static (Vite) | — | Vite `server.proxy` forwards `/api/*` to Hono in dev — eliminated in production where Hono serves both |

---

## Project Constraints (from CLAUDE.md)

These directives override research defaults. The planner must verify compliance.

| Directive | Constraint |
|-----------|------------|
| Tech stack is locked | React 19.2.7, Vite 8.0.16, TypeScript 6.0.3, Hono 4.12.25, shadcn/ui (CLI), Tailwind CSS 4.3.1, Framer Motion 12.40.0, TanStack Query 5.101.0, Zustand 5.0.14, Lucide React, concurrently 10.0.3, tsx 4.x |
| No keyring-node in Phase 1 | D-11 overrides: use `~/.config/dailydash/secrets.json` |
| No better-sqlite3/Drizzle in Phase 1 | D-12 overrides: use JSON state.json only |
| No pure SPA | BFF architecture required — Hono backend, browser never calls external APIs |
| No Electron | Local web app in browser tab only |
| No Next.js | Vite + Hono |
| Monorepo layout | `client/` (Vite/React) + `server/` (Hono) directories; single root `package.json` with workspaces or scripts |
| Tailwind v4 | No `tailwind.config.js`; uses `@tailwindcss/vite` plugin |
| shadcn/ui | CLI-installed; components copied into repo via `npx shadcn@latest add` |
| GSD workflow | All edits through GSD entry points |

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| React | 19.2.7 | UI component tree | Locked in CLAUDE.md; React 19 concurrent features [VERIFIED: npm registry] |
| Vite | 8.0.16 | Frontend bundler + HMR dev server | Locked; fastest HMR, `server.proxy` for BFF [VERIFIED: npm registry] |
| TypeScript | 6.0.3 | Type safety front + back | Locked; Vite 8 uses TS 6 internally [VERIFIED: npm registry] |
| Hono | 4.12.25 | Local Node.js backend | Locked; ultralight, TypeScript-first [VERIFIED: npm registry] |
| @hono/node-server | 2.0.4 | Node.js HTTP adapter for Hono | Required peer for Hono on Node; requires Node >=20 [VERIFIED: npm registry] |
| @vitejs/plugin-react | 6.0.2 | React JSX + Fast Refresh | Required Vite plugin for React [VERIFIED: npm registry] |
| @tailwindcss/vite | 4.3.1 | Tailwind v4 Vite plugin | Replaces PostCSS config; no tailwind.config.js [VERIFIED: npm registry] |
| tailwindcss | 4.3.1 | Utility-first styling | Locked; v4 CSS-variable approach [VERIFIED: npm registry] |
| shadcn/ui | (CLI) | Component library | CLI-installs Radix + Tailwind components into repo [CITED: ui.shadcn.com/docs/tailwind-v4] |
| framer-motion | 12.40.0 | Panel entrance + interaction animations | Locked; sole animation library per UI-SPEC [VERIFIED: npm registry] |
| @tanstack/react-query | 5.101.0 | Server state, data fetching, polling | Locked; `refetchInterval` for panel refresh [VERIFIED: npm registry] |
| zustand | 5.0.14 | Client-side UI state | Locked; panel collapse, UI-only state [VERIFIED: npm registry] |
| zod | 4.4.3 | Config/secrets schema validation | Validates `config.json` + `secrets.json` shape at startup [VERIFIED: npm registry] |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| concurrently | 10.0.3 | Run Vite dev server + Hono simultaneously | Single `npm run dev` command [VERIFIED: npm registry] |
| tsx | 4.22.4 | Run TypeScript backend without compile step | `tsx --watch server/index.ts` in dev [VERIFIED: npm registry] |
| lucide-react | 1.18.0 | Icon set | Installed by shadcn/ui CLI; panel header icons [VERIFIED: npm registry] |
| vitest | 4.1.8 | Unit/component test runner | Vite-native, fast, same transform pipeline [VERIFIED: npm registry] |
| @testing-library/react | 16.3.2 | React component testing utilities | React 19 compatible (peerDep `^18.0.0 \|\| ^19.0.0`) [VERIFIED: npm registry] |
| jsdom | 29.1.1 | DOM environment for vitest | `environment: 'jsdom'` in vitest config [VERIFIED: npm registry] |
| write-file-atomic | 8.0.0 | Atomic JSON file writes | state.json persistence without corruption risk (maintained by npm org) [VERIFIED: npm registry] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `tsx --watch` | `node --watch --import tsx/esm` | Both work; `tsx --watch` has integrated esbuild watch (~20ms restart); `node --watch` requires Node 22+ for stable `--import`. tsx watch is simpler and faster. |
| `write-file-atomic` | Manual temp+rename (`fs.rename`) | `write-file-atomic` is npm's own package (same authors); handles edge cases on Windows; cleaner API. Manual pattern works but adds ~15 lines of boilerplate. |
| Vitest | Jest | Vitest shares Vite's transform pipeline; no separate Babel config; native ESM. Jest requires extra config for ESM and TypeScript. |
| Zod v4 | Zod v3 | Zod 4 is the current release on npm. Breaking change: `z.string().email()` → `z.email()`; `z.record()` now requires 2 args. For new projects, use v4 idioms from the start. |

**Installation:**
```bash
# Root-level dev deps
npm install -D concurrently tsx typescript vitest jsdom @testing-library/react @testing-library/jest-dom

# Client (Vite frontend)
npm install react react-dom @vitejs/plugin-react tailwindcss @tailwindcss/vite framer-motion @tanstack/react-query zustand lucide-react
npm install -D vite typescript

# Server (Hono backend)
npm install hono @hono/node-server zod write-file-atomic

# shadcn/ui components (CLI, not npm install)
npx shadcn@latest init
npx shadcn@latest add card badge button skeleton separator scroll-area tooltip
```

**Note on npm + React 19 peer dep conflicts:** When running `npx shadcn@latest add` you may see ERESOLVE errors because some Radix UI packages have `peerDependencies: "react": "^16.x || ^17.x || ^18.x"`. Use `--legacy-peer-deps` flag or accept when prompted by the shadcn CLI. [CITED: ui.shadcn.com/docs/react-19]

---

## Package Legitimacy Audit

> slopcheck defaults to PyPI and incorrectly flagged all Node.js packages. All packages verified against npm registry directly via `npm view`.

| Package | Registry | Age | Source Repo | npm Verified | Disposition |
|---------|----------|-----|-------------|-------------|-------------|
| vite | npm | 6 yrs (2020) | github.com/vitejs/vite | [OK] | Approved |
| @vitejs/plugin-react | npm | 5 yrs (2021) | github.com/vitejs/vite-plugin-react | [OK] | Approved |
| react / react-dom | npm | 15 yrs (2011) | github.com/facebook/react | [OK] | Approved |
| typescript | npm | 14 yrs (2012) | github.com/microsoft/TypeScript | [OK] | Approved |
| tailwindcss | npm | 9 yrs (2017) | github.com/tailwindlabs/tailwindcss | [OK] | Approved |
| @tailwindcss/vite | npm | 2 yrs (2024) | github.com/tailwindlabs/tailwindcss | [OK] | Approved (official Tailwind org) |
| hono | npm | 5 yrs (2021) | github.com/honojs/hono | [OK] | Approved |
| @hono/node-server | npm | 3 yrs (2023) | github.com/honojs/node-server | [OK] | Approved (official Hono org) |
| framer-motion | npm | 7 yrs (2019) | github.com/motiondivision/motion | [OK] | Approved |
| @tanstack/react-query | npm | 4 yrs (2022) | github.com/TanStack/query | [OK] | Approved |
| zustand | npm | 7 yrs (2019) | github.com/pmndrs/zustand | [OK] | Approved |
| concurrently | npm | 11 yrs (2015) | github.com/open-cli-tools/concurrently | [OK] | Approved |
| tsx | npm | 11 yrs (2015) | github.com/privatenumber/tsx | [OK] | Approved |
| lucide-react | npm | 6 yrs (2020) | github.com/lucide-icons/lucide | [OK] | Approved |
| zod | npm | 6 yrs (2020) | github.com/colinhacks/zod | [OK] | Approved |
| vitest | npm | 4 yrs (2021) | github.com/vitest-dev/vitest | [OK] | Approved |
| @testing-library/react | npm | 7 yrs (2019) | github.com/testing-library/react-testing-library | [OK] | Approved |
| jsdom | npm | 15 yrs (2011) | github.com/jsdom/jsdom | [OK] | Approved |
| write-file-atomic | npm | 12 yrs (2014) | github.com/npm/write-file-atomic | [OK] | Approved (maintained by npm org) |

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

---

## Architecture Patterns

### System Architecture Diagram

```
Browser (localhost:5173 dev / :3000 prod)
  │
  │ Static assets (Vite bundles)
  │ /api/* requests (proxied in dev via vite server.proxy → :4000)
  ▼
Vite Dev Server (dev only)          Hono Node.js Server (:4000)
  │  proxy /api/* ──────────────────►  │
  │                                    │  Reads at startup:
  │  Static HTML/JS/CSS (prod)         │  ~/.config/dailydash/secrets.json (Zod validated)
  │  ◄──── Hono serves static ──────── │  ~/.config/dailydash/config.json  (Zod validated)
  │                                    │
  │                                    │  Routes:
  │                                    │  GET /api/load
  │                                    │    └─ reads state.json
  │                                    │    └─ writes lastOpenedAt (atomic)
  │                                    │    └─ returns {lastOpenedAt, config}
  │                                    │
  │                                    │  GET /api/status  (walking skeleton probe)
  │                                    │    └─ returns {ok: true}
  │                                    │
  │  ◄────── JSON response ────────────│
  │
React App (TanStack Query)
  │
  ├─ useQuery(['load']) → GET /api/load
  │    └─ populates Zustand: lastOpenedAt, panelConfig
  │
  └─ DashboardShell
       ├─ Framer Motion stagger (mounts on each open)
       └─ 7 × PanelSlot (real header + shimmer skeleton)
            CardHeader: PANEL NAME (ALL CAPS, weight 600, 0.06em tracking)
            CardContent: SkeletonRows per UI-SPEC shapes
            CSS variables: all colors/spacing from src/index.css :root
```

### Recommended Project Structure

```
dailydash/                    ← repo root
├── package.json              ← root scripts (dev, build, test)
├── tsconfig.json             ← base TS config (referenced by client/server)
├── client/                   ← Vite + React frontend
│   ├── package.json
│   ├── vite.config.ts
│   ├── tsconfig.json         ← extends root, adds "dom" lib, "bundler" moduleResolution
│   ├── tsconfig.app.json
│   ├── src/
│   │   ├── index.css         ← ALL design tokens (@import "tailwindcss" + :root vars)
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── components/
│   │   │   ├── ui/           ← shadcn/ui CLI-installed components land here
│   │   │   ├── panels/       ← PanelShell.tsx + 7 placeholder panel components
│   │   │   └── layout/       ← DashboardGrid.tsx, DashboardShell.tsx
│   │   ├── providers/        ← PanelProvider interface + QueryProvider wrapper
│   │   ├── store/            ← Zustand stores (ui-state.ts)
│   │   └── lib/
│   │       └── utils.ts      ← shadcn cn() utility
│   └── public/
├── server/                   ← Hono backend
│   ├── package.json
│   ├── tsconfig.json         ← extends root, adds "node" types, "nodenext" moduleResolution
│   ├── index.ts              ← entry: serve() call
│   ├── app.ts                ← Hono app, route registration
│   ├── config/
│   │   ├── loader.ts         ← reads + Zod-validates secrets.json + config.json
│   │   └── schemas.ts        ← Zod schemas for SecretsConfig, AppConfig, AppState
│   ├── routes/
│   │   ├── load.ts           ← GET /api/load — reads/writes state.json
│   │   └── status.ts         ← GET /api/status — health probe
│   └── providers/
│       └── types.ts          ← PanelProvider interface (consumed by Phase 2+)
└── .gitignore                ← must include: node_modules, dist, .env, *.db
```

### Pattern 1: Vite dev proxy — browser never hits external APIs

**What:** Vite's `server.proxy` rewrites `/api/*` requests to the Hono backend port in development. No CORS config needed in dev.

**When to use:** All development. In production, Hono serves both API routes AND the Vite build's static dist/ folder — proxy not needed.

**Example:**
```typescript
// client/vite.config.ts
// Source: https://vite.dev/config/server-options.html
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
        // Do NOT rewrite — Hono mounts all routes under /api directly
      },
    },
  },
})
```

### Pattern 2: Hono backend minimal scaffold

**What:** Hono app with CORS (for production flexibility) + logger + routes; served via `@hono/node-server`.

**Example:**
```typescript
// server/app.ts
// Source: https://hono.dev/docs/getting-started/nodejs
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

export default app
```

```typescript
// server/index.ts
import { serve } from '@hono/node-server'
import { app } from './app.js'

const PORT = 4000
serve({ fetch: app.fetch, port: PORT }, () => {
  console.log(`Hono running on http://localhost:${PORT}`)
})
```

### Pattern 3: Config/secrets loader with Zod v4

**What:** At server startup, read both JSON files (creating them with defaults if missing), validate with Zod, crash early with a useful error if invalid.

**Critical Zod v4 note:** `z.string().email()` is gone — use `z.email()`. `z.record()` now requires 2 args: `z.record(z.string(), z.string())`.

**Example:**
```typescript
// server/config/schemas.ts
// Source: https://zod.dev/ (v4 API)
import { z } from 'zod'

export const AppConfigSchema = z.object({
  quickLinks: z.array(z.object({
    label: z.string(),
    url: z.string().url(),
    icon: z.string().optional(),
  })).default([]),
  calendarIds: z.array(z.string()).default([]),
  projectDirs: z.array(z.string()).default([]),
  agentEndpoints: z.array(z.string().url()).default([]),
  location: z.object({
    lat: z.number().optional(),
    lng: z.number().optional(),
  }).optional(),
})

export const SecretsConfigSchema = z.object({
  uptimeRobotApiKey: z.string().min(1).optional(),
  anthropicApiKey: z.string().min(1).optional(),
  googleRefreshToken: z.string().min(1).optional(),
})

export const AppStateSchema = z.object({
  lastOpenedAt: z.string().datetime().optional(),
})

export type AppConfig = z.infer<typeof AppConfigSchema>
export type SecretsConfig = z.infer<typeof SecretsConfigSchema>
export type AppState = z.infer<typeof AppStateSchema>
```

```typescript
// server/config/loader.ts
import { readFileSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { AppConfigSchema, SecretsConfigSchema, type AppConfig, type SecretsConfig } from './schemas.js'

const CONFIG_DIR = join(homedir(), '.config', 'dailydash')

function ensureConfigDir() {
  if (!existsSync(CONFIG_DIR)) {
    mkdirSync(CONFIG_DIR, { recursive: true })
  }
}

function readJsonFile<T>(filePath: string, defaults: T): T {
  if (!existsSync(filePath)) {
    writeFileSync(filePath, JSON.stringify(defaults, null, 2))
    return defaults
  }
  return JSON.parse(readFileSync(filePath, 'utf-8')) as T
}

export function loadConfig(): AppConfig {
  ensureConfigDir()
  const raw = readJsonFile(join(CONFIG_DIR, 'config.json'), {})
  return AppConfigSchema.parse(raw)
}

export function loadSecrets(): SecretsConfig {
  ensureConfigDir()
  const raw = readJsonFile(join(CONFIG_DIR, 'secrets.json'), {})
  return SecretsConfigSchema.parse(raw)
}

export const CONFIG_PATH = {
  config: join(CONFIG_DIR, 'config.json'),
  secrets: join(CONFIG_DIR, 'secrets.json'),
  state: join(CONFIG_DIR, 'state.json'),
}
```

### Pattern 4: Atomic lastOpenedAt write

**What:** `write-file-atomic` ensures state.json is never half-written on crash. Triggered by `GET /api/load`.

**Example:**
```typescript
// server/routes/load.ts
import { Hono } from 'hono'
import { readFileSync, existsSync } from 'node:fs'
import writeFileAtomic from 'write-file-atomic'
import { AppStateSchema } from '../config/schemas.js'
import { CONFIG_PATH } from '../config/loader.js'

export const loadRoute = new Hono()

loadRoute.get('/load', async (c) => {
  // Read existing state
  const rawState = existsSync(CONFIG_PATH.state)
    ? JSON.parse(readFileSync(CONFIG_PATH.state, 'utf-8'))
    : {}
  const prevState = AppStateSchema.parse(rawState)

  // Write new lastOpenedAt atomically
  const newState = { ...prevState, lastOpenedAt: new Date().toISOString() }
  await writeFileAtomic(CONFIG_PATH.state, JSON.stringify(newState, null, 2))

  return c.json({ lastOpenedAt: prevState.lastOpenedAt ?? null })
})
```

### Pattern 5: Tailwind v4 + shadcn/ui — media-query dark mode (NO .dark class)

**What:** shadcn/ui's `npx shadcn@latest init` generates a CSS with `:root` (light) and `.dark` class. You must replace `.dark { :root { ... } }` with `@media (prefers-color-scheme: light) { :root { ... } }` per D-04 and the UI-SPEC token contract.

**The `@theme inline` pattern:** Tailwind v4 uses `@theme inline` to expose CSS custom properties already defined in `:root` as Tailwind utility classes. The `inline` modifier is critical when variables reference other variables — it embeds the reference directly in the utility class rather than the cascading value, avoiding double-variable bugs.

**Authoritative CSS structure (from 01-UI-SPEC.md — DO NOT DEVIATE):**
```css
/* client/src/index.css */

@import "tailwindcss";

@layer base {
  :root {
    /* Dark values are canonical — defined directly on :root */
    --background: oklch(0.13 0.01 264);
    --foreground: oklch(0.93 0.01 264);
    /* ... all other tokens from UI-SPEC ... */
    --radius: 8px;
    --radius-sm: 4px;
    --radius-lg: 12px;
    --radius-full: 9999px;
  }

  @media (prefers-color-scheme: light) {
    :root {
      /* Light overrides only — dark values remain from above */
      --background: oklch(0.98 0.005 264);
      --foreground: oklch(0.15 0.01 264);
      /* ... light overrides per UI-SPEC ... */
    }
  }
}

/* Expose tokens as Tailwind utilities */
@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-border: var(--border);
  --color-ring: var(--ring);
  --color-status-up: var(--status-up);
  --color-status-down: var(--status-down);
  --color-status-paused: var(--status-paused);
  --color-status-unknown: var(--status-unknown);
  --font-sans: var(--font-sans);
  --radius: var(--radius);
}
```

**Key insight:** shadcn components use `bg-background`, `text-foreground`, etc. These Tailwind utilities only resolve correctly if `@theme inline` maps them. Without it, shadcn components render with missing/wrong colors.

### Pattern 6: Framer Motion 12 stagger entrance

**What:** Each of the 7 panels gets `initial/animate/exit` variants. The stagger is achieved via `staggerChildren` on the container. `useReducedMotion()` returns a boolean — when true, all durations → 0, no stagger.

**Key constraint (D-09):** The entrance runs on every mount. Panel components must be rendered from a wrapper that always unmounts/remounts on navigation-level open, NOT re-renders caused by data fetches. TanStack Query refetches must only update internal panel state, never unmount the panel wrapper.

**Example:**
```typescript
// client/src/components/layout/DashboardShell.tsx
// Source: https://motion.dev/docs/react-motion-component (stagger variants pattern)
import { motion, useReducedMotion } from 'framer-motion'

const STAGGER_DELAY_MS = 0.04 // 40ms between panels per UI-SPEC
const PANEL_DURATION_MS = 0.2  // 200ms per panel per UI-SPEC

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const prefersReducedMotion = useReducedMotion()

  const containerVariants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: prefersReducedMotion ? 0 : STAGGER_DELAY_MS,
      },
    },
  }

  const panelVariants = {
    hidden: { opacity: 0, y: prefersReducedMotion ? 0 : 8 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: prefersReducedMotion ? 0 : PANEL_DURATION_MS,
        ease: [0, 0, 0.2, 1],
      },
    },
  }

  return (
    <motion.div
      className="dashboard-grid"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      {/* Each panel wrapped in: */}
      {/* <motion.div variants={panelVariants}> ... </motion.div> */}
      {children}
    </motion.div>
  )
}
```

**Stagger index order per UI-SPEC:** Uptime=0, Email=1, Weather=2, Agents=3, Notes=4, Calendar=5, Quick Links=6.

### Pattern 7: Provider contract interface

**What:** A TypeScript interface every Phase 2–5 panel data provider implements. Lives in `server/providers/types.ts`. Phase 1 defines it but does not implement concrete providers.

**Recommended shape:**
```typescript
// server/providers/types.ts
export interface PanelProvider<TData> {
  /** Unique panel identifier — matches the panel slot key */
  readonly id: string

  /**
   * Fetch fresh data from the upstream source.
   * Throws on unrecoverable error; returns null on "no data yet" state.
   */
  fetch(): Promise<TData>

  /**
   * Return cached data if still fresh (within maxAgeMs), else fetch().
   * Panel routes call this — never fetch() directly.
   */
  getOrFetch(maxAgeMs: number): Promise<TData>

  /**
   * Last successful fetch timestamp. null if never fetched.
   */
  lastFetchedAt: Date | null
}

/** Shape every Hono panel route returns to the client */
export interface PanelResponse<TData> {
  data: TData | null
  lastFetchedAt: string | null  // ISO 8601
  error: string | null
}
```

**Frontend panel registry** — drives the 7 placeholder slots:
```typescript
// client/src/components/panels/panel-registry.ts
export const PANEL_REGISTRY = [
  { id: 'uptime',    label: 'UPTIME',       icon: 'Activity',   colSpan: 1, rowSpan: 2, staggerIndex: 0 },
  { id: 'email',     label: 'EMAIL',        icon: 'Mail',       colSpan: 1, rowSpan: 2, staggerIndex: 1 },
  { id: 'weather',   label: 'WEATHER',      icon: 'Cloud',      colSpan: 1, rowSpan: 1, staggerIndex: 2 },
  { id: 'agents',    label: 'AGENTS',       icon: 'Bot',        colSpan: 1, rowSpan: 1, staggerIndex: 3 },
  { id: 'notes',     label: 'NOTES',        icon: 'FileText',   colSpan: 1, rowSpan: 1, staggerIndex: 4 },
  { id: 'calendar',  label: 'CALENDAR',     icon: 'Calendar',   colSpan: 1, rowSpan: 1, staggerIndex: 5 },
  { id: 'quicklinks',label: 'QUICK LINKS',  icon: 'Link',       colSpan: 1, rowSpan: 1, staggerIndex: 6 },
] as const

export type PanelId = (typeof PANEL_REGISTRY)[number]['id']
```

### Pattern 8: Shimmer skeleton CSS keyframe

**What:** The shimmer is CSS-native for performance (not Framer Motion). Uses a `background-position` animation per UI-SPEC.

```css
/* Add to src/index.css after @layer base */
@keyframes shimmer {
  0%   { background-position: -200% 0; }
  100% { background-position:  200% 0; }
}

.shimmer {
  background: linear-gradient(
    90deg,
    var(--muted) 25%,
    oklch(from var(--muted) calc(l + 0.05) c h) 50%,
    var(--muted) 75%
  );
  background-size: 200% 100%;
  animation: shimmer 1.5s ease-in-out infinite;
}

@media (prefers-reduced-motion: reduce) {
  .shimmer { animation: none; }
}
```

### Pattern 9: TypeScript 6 — critical tsconfig split

**What:** TypeScript 6 changed 9 defaults. A monorepo needs separate tsconfig files for client (bundler resolution, DOM lib) and server (nodenext resolution, node types). The root tsconfig is a base only.

**Key TS 6 changes that affect this project:**
- `strict: true` is now default — all code must be type-safe from day 1
- `module: esnext` is now default — all imports must be ESM; no `require()`
- `types: []` is now default — you MUST explicitly declare `"types": ["node"]` in server tsconfig and `"types": ["vite/client"]` in client tsconfig, or global types like `process`, `__dirname` won't be found
- `moduleResolution node` is deprecated — use `"bundler"` for client (Vite handles resolution), `"nodenext"` for server
- `baseUrl` as a lookup root is deprecated — use explicit `paths` entries

```jsonc
// tsconfig.json (root base)
{
  "compilerOptions": {
    "target": "es2025",
    "strict": true,
    "resolveJsonModule": true,
    "skipLibCheck": true,
    "esModuleInterop": true
  }
}

// client/tsconfig.app.json
{
  "extends": "../tsconfig.json",
  "compilerOptions": {
    "lib": ["es2025", "dom", "dom.iterable"],
    "module": "esnext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "types": ["vite/client"],
    "paths": { "@/*": ["./src/*"] }
  },
  "include": ["src"]
}

// server/tsconfig.json
{
  "extends": "../tsconfig.json",
  "compilerOptions": {
    "lib": ["es2025"],
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "types": ["node"],
    "outDir": "./dist",
    "rootDir": "."
  },
  "include": ["."]
}
```

**Note on server ESM imports:** With `moduleResolution: nodenext`, TypeScript requires explicit `.js` extensions on local imports even for `.ts` source files. Write `import { app } from './app.js'` — the `.js` extension is required; `tsx` resolves it to the `.ts` file at runtime.

### Anti-Patterns to Avoid

- **Using `.dark` class for dark mode:** shadcn/ui's init scaffold uses `.dark { :root { ... } }`. This requires JavaScript class toggling. Replace with `@media (prefers-color-scheme: light) { :root { ... } }` per D-04.
- **Rewriting `/api` in Vite proxy:** Hono routes are mounted at `/api/load`, `/api/status`. If Vite rewrites `/api` → `/`, Hono can't match them. Remove `rewrite` from the proxy config.
- **Installing better-sqlite3/Drizzle in Phase 1:** Explicitly locked out by D-12. Any Drizzle imports in Phase 1 code are a violation.
- **Importing keyring-node in Phase 1:** Locked out by D-11. Secrets come from `secrets.json` only.
- **Triggering entrance animation on data refetch:** The `motion.div` wrapper with `initial="hidden" animate="visible"` must NOT be inside a component that re-renders on TanStack Query state changes. The panel shell receives children; data components are children.
- **Hard-coded hex in component code:** Every color must be `var(--token-name)`. No `#` or `rgb()` directly in JSX className or inline styles.
- **Using `types: []` accidentally with no override:** TypeScript 6 defaults `types` to `[]`. Without `"types": ["node"]` in server tsconfig, `process.env`, `__dirname`, and `Buffer` will all be undefined.
- **Shadcn components without `@theme inline`:** Without the `@theme inline` block mapping `--color-background: var(--background)`, Tailwind utility classes like `bg-background` resolve to nothing.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Atomic file writes | Custom temp+rename logic | `write-file-atomic` | Handles Windows file-locking edge cases, cleanup on failure, owned by npm org |
| Config schema validation | Ad-hoc type assertions | Zod v4 `.parse()` | Zod throws descriptive errors with field paths; type inference is free |
| Panel entrance stagger | `setTimeout` + `useState` | Framer Motion `staggerChildren` | Integrates with React lifecycle, handles interruption, respects reduced motion |
| Dark/light theming | JS class toggle + localStorage | CSS `@media (prefers-color-scheme)` | Zero JS, live OS-switch re-render, no flash of wrong theme on load |
| Dev proxy (no CORS) | CORS middleware on Hono | Vite `server.proxy` | Dev-only, zero runtime overhead, removed in production automatically |
| Skeleton loading states | Animated divs by hand | shadcn `<Skeleton>` + CSS shimmer class | Consistent border-radius, color tokens, accessible |

**Key insight:** For a local-only personal tool, the right abstractions are thin — but the ones that prevent data corruption (atomic writes), type-unsafety (Zod), and theming bugs (CSS variables over JS) are non-negotiable.

---

## Common Pitfalls

### Pitfall 1: shadcn `.dark` class ships with init — not compatible with D-04

**What goes wrong:** `npx shadcn@latest init` generates an `index.css` with light values under `:root` and dark values under `.dark { :root { ... } }`. Without a JavaScript theme-toggle that adds `.dark` to `<html>`, the dark theme never activates. The app renders permanently light.

**Why it happens:** shadcn defaults to class-based dark mode for maximum flexibility (supports manual toggle). The project requires media-query-only mode.

**How to avoid:** After `shadcn init`, manually edit `src/index.css`: replace `.dark { :root { ... } }` with `@media (prefers-color-scheme: light) { :root { ... } }`. Move the dark-canonical values to the base `:root` block. Apply the exact token values from `01-UI-SPEC.md` (the token reference section).

**Warning signs:** App renders in light mode on a system with dark mode enabled.

### Pitfall 2: TypeScript 6 `types: []` default breaks Node.js globals

**What goes wrong:** Server code references `process.env.NODE_ENV`, `Buffer`, `__dirname`, or `URL`. TypeScript 6's `types: []` default means `@types/node` is not automatically included. Every Node global throws a "cannot find name" error.

**Why it happens:** TypeScript 6 changed the `types` default from "auto-enumerate @types/*" to empty array.

**How to avoid:** Add `"types": ["node"]` explicitly to `server/tsconfig.json`. Also add `@types/node` to dev dependencies: `npm install -D @types/node`.

**Warning signs:** `Cannot find name 'process'` or `Cannot find name '__dirname'` TypeScript errors in server code that previously worked.

### Pitfall 3: Vite proxy `/api` rewrite removes path prefix — Hono routes break

**What goes wrong:** Adding `rewrite: (path) => path.replace(/^\/api/, '')` causes `/api/load` to hit Hono at `/load`. Hono routes registered as `/api/load` return 404.

**Why it happens:** The rewrite example in Vite docs targets backends that don't mount at `/api`. Hono in this project IS mounted at `/api/*`.

**How to avoid:** Omit the `rewrite` function. Vite forwards `/api/load` → `http://localhost:4000/api/load` unchanged. Hono matches `/api/load`.

**Warning signs:** All `/api/*` calls return 404 from Hono despite routes being registered.

### Pitfall 4: Framer Motion entrance re-triggers on TanStack Query refetch

**What goes wrong:** If the `motion.div` container with `initial="hidden" animate="visible"` is inside a component that conditionally renders based on query state (e.g., `if (isLoading) return <Spinner />`), React unmounts and remounts the panel on state transitions, re-playing the entrance animation on every refetch.

**Why it happens:** React unmounts components that are removed from the tree. Conditional rendering = unmount = remount = entrance replay.

**How to avoid:** Keep the `motion.div` wrapper stable. Pass `isLoading` as a prop to the panel child; the panel child renders a skeleton conditionally inside its `CardContent`. The wrapper never unmounts.

**Warning signs:** Panels animate in on every 30-second UptimeRobot poll.

### Pitfall 5: `@theme inline` missing — shadcn utility classes resolve to nothing

**What goes wrong:** Tailwind v4 needs `@theme inline { --color-background: var(--background); ... }` to wire CSS custom properties to Tailwind utility class names. Without it, `bg-background`, `text-foreground`, `border-border` — which all shadcn components use — produce no CSS output.

**Why it happens:** In Tailwind v3, `tailwind.config.js` wired color tokens. In v4, that config is gone; `@theme inline` is the replacement.

**How to avoid:** After `shadcn init` and replacing the `.dark` block, add the `@theme inline` block mapping every shadcn color token to its corresponding CSS variable.

**Warning signs:** shadcn components render with no background color, borders invisible, or unstyled.

### Pitfall 6: Server ESM imports need `.js` extension even for `.ts` files

**What goes wrong:** With `moduleResolution: nodenext` in `server/tsconfig.json`, TypeScript requires explicit `.js` extensions on local imports. Writing `import { app } from './app'` causes TypeScript error TS2835. tsx resolves `.js` to `.ts` at runtime, but TypeScript compilation will fail.

**Why it happens:** Node.js ESM spec requires explicit extensions. TypeScript 6 enforces this when `moduleResolution: nodenext`.

**How to avoid:** Always write `import { app } from './app.js'` (`.js` extension) even though the actual file is `app.ts`. tsx handles the resolution transparently at runtime.

**Warning signs:** TS2835 "Relative import paths need explicit file extensions" errors in server code.

### Pitfall 7: React 19 + Radix UI ERESOLVE error during shadcn add

**What goes wrong:** `npm install` fails with ERESOLVE because some Radix UI packages declare peerDependencies for `react@^16.x || ^17.x || ^18.x`.

**Why it happens:** Package maintainers haven't yet updated peer dep ranges to include `^19.0`.

**How to avoid:** Use `--legacy-peer-deps` flag: `npx shadcn@latest add card badge --legacy-peer-deps`. The packages work correctly with React 19 at runtime — the peer dep restriction is cosmetic at this point.

**Warning signs:** `npm error ERESOLVE unable to resolve dependency tree` during shadcn add.

---

## Code Examples

Verified patterns from official sources:

### concurrently dev command (root package.json)
```json
{
  "scripts": {
    "dev": "concurrently \"tsx --watch server/index.ts\" \"vite --config client/vite.config.ts\"",
    "build": "tsc -p server/tsconfig.json && vite build --config client/vite.config.ts",
    "test": "vitest run --config client/vite.config.ts"
  }
}
```

### TanStack Query — dashboard load call
```typescript
// client/src/App.tsx
// Source: https://tanstack.com/query/latest/docs/framework/react/guides/polling
import { useQuery } from '@tanstack/react-query'

function useDashboardLoad() {
  return useQuery({
    queryKey: ['dashboard-load'],
    queryFn: async () => {
      const res = await fetch('/api/load')
      if (!res.ok) throw new Error('Failed to load dashboard state')
      return res.json() as Promise<{ lastOpenedAt: string | null }>
    },
    staleTime: Infinity, // Only fetch once per session — lastOpenedAt is a write side effect
  })
}
```

### Bento grid CSS (inside component className or global)
```css
/* client/src/components/layout/DashboardGrid.module.css */
.grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-auto-rows: minmax(0, 1fr);
  gap: var(--space-6);
  padding: var(--space-6);
  height: 100dvh;
}

/* Panel size assignments per UI-SPEC layout matrix */
.panelUptime  { grid-row: span 2; }
.panelEmail   { grid-row: span 2; }

@media (max-width: 1023px) {
  .grid { grid-template-columns: repeat(2, 1fr); }
}

@media (max-width: 767px) {
  .grid { grid-template-columns: 1fr; height: auto; }
}
```

### Vitest config
```typescript
// vitest.config.ts (root)
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./client/src/test-setup.ts'],
    include: ['client/src/**/*.test.{ts,tsx}', 'server/**/*.test.ts'],
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './client/src') },
  },
})
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `tailwind.config.js` | `@theme inline` in CSS | Tailwind v4 (Feb 2025) | No JS config; tokens live in CSS |
| `.dark` class toggle | `@media (prefers-color-scheme)` as default | Tailwind v4 default | Media-query dark mode is now zero-config |
| `node --loader tsx` | `tsx --watch` or `node --import tsx` | tsx v4 (Node 20+) | `--watch` flag is tsx's integrated watch mode; `--import tsx` is Node's loader API |
| `ts-node` | `tsx` | 2023+ | `tsx` is ESM-first, uses esbuild, 20ms vs 500ms+ restart |
| `react-day-picker` forwardRef | React 19 compatible components | shadcn v4 update 2025 | shadcn removed forwardRef from components for React 19 |
| `z.string().email()` | `z.email()` | Zod v4 (2025) | Format validators are now top-level functions |
| `keytar` | `keyring-node` | 2023 (keytar archived) | keyring-node is 100% API-compatible NAPI successor |

**Deprecated/outdated:**

- `--module amd/umd/systemjs`: Removed in TypeScript 6. Use ESM.
- `tailwindcss-animate`: Deprecated in Tailwind v4; replaced by `tw-animate-css`. Phase 1 does not need this (Framer Motion handles animations; CSS shimmer handles skeletons).
- `keytar`: Archived/deprecated. Do not install. (Also not needed in Phase 1 — secrets.json approach used.)
- `ts-node`: Use `tsx` instead for ESM compatibility and speed.

---

## Runtime State Inventory

Phase 1 is greenfield — no application code exists. There is no runtime state to migrate.

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| Stored data | None — Phase 1 creates state.json fresh | None |
| Live service config | None — no running service exists yet | None |
| OS-registered state | None — no launchd/systemd/pm2 setup yet | None |
| Secrets/env vars | None — `~/.config/dailydash/` does not exist yet; created on first run | None |
| Build artifacts | None — no prior build exists | None |

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Hono backend (@hono/node-server requires >=20) | ✓ | v25.8.1 | — |
| npm | Package installation | ✓ | 11.11.0 | — |
| npx | shadcn/ui CLI install | ✓ | (with npm) | — |
| tsx (global) | Backend watch in dev | ✗ | — | Install locally: `npm install -D tsx`, run via `./node_modules/.bin/tsx` |
| concurrently (global) | Single start command | ✗ | — | Install locally: `npm install -D concurrently`, run via npm scripts |
| `~/.config/dailydash/` | Config/secrets/state storage | ✗ | — | Created at first run by `ensureConfigDir()` |

**Missing dependencies with no fallback:** none — all have local install paths via npm.

**Missing dependencies with fallback:**
- `tsx` and `concurrently` are not globally installed but are standard project devDependencies; npm scripts resolve them from `node_modules/.bin/` automatically.

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.8 |
| Config file | `vitest.config.ts` (root) — Wave 0 creates this |
| Quick run command | `vitest run` |
| Full suite command | `vitest run --coverage` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| FND-01 | Single `npm run dev` starts both Vite + Hono | smoke/manual | `npm run dev` — manual verification | ❌ Wave 0 |
| FND-02 | Browser fetch to `/api/*` routes to Hono — no direct external calls | integration | `vitest run server/routes/load.test.ts` | ❌ Wave 0 |
| FND-03 | `secrets.json` absent from git tree and from API responses | manual + unit | `git check-ignore ~/.config/dailydash/secrets.json` + `grep -r "apiKey" dist/` | ❌ Wave 0 |
| FND-04 | Config loaded at startup + Zod validation rejects invalid shapes | unit | `vitest run server/config/loader.test.ts` | ❌ Wave 0 |
| FND-05 | `lastOpenedAt` written atomically; state.json survives restart | unit | `vitest run server/routes/load.test.ts` | ❌ Wave 0 |
| UX-04 | Dark tokens on `:root`, light overrides under `@media prefers-color-scheme: light` | unit (CSS parsing) / manual | Visual: toggle OS theme + reload | ❌ Wave 0 |
| UX-05 | All 7 panels render in grid, no overflow | component | `vitest run client/src/components/layout/DashboardGrid.test.tsx` | ❌ Wave 0 |
| UX-08 | No hard-coded hex in component code; all tokens via CSS variables | lint/grep | `grep -r '#[0-9a-fA-F]\{3,6\}' client/src/` (should return 0 matches) | ❌ Wave 0 |

### Sampling Rate

- **Per task commit:** `vitest run` (all unit tests, ~10s)
- **Per wave merge:** `vitest run --coverage`
- **Phase gate:** Full suite green + manual OS-theme toggle verification before `/gsd:verify-work`

### Wave 0 Gaps

- [ ] `vitest.config.ts` — root vitest config with jsdom + React plugin
- [ ] `client/src/test-setup.ts` — `@testing-library/jest-dom` import
- [ ] `server/config/loader.test.ts` — Zod validation unit tests (valid/invalid shapes)
- [ ] `server/routes/load.test.ts` — lastOpenedAt read/write + atomic write unit tests
- [ ] `client/src/components/layout/DashboardGrid.test.tsx` — 7 panels rendered, no overflow

---

## Security Domain

> `security_enforcement` is not explicitly set to `false` in config — treating as enabled.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No | No user auth in Phase 1 (single-user local tool) |
| V3 Session Management | No | No session — local app, no login |
| V4 Access Control | Partial | Secrets accessible only to server process; secrets.json file permissions (OS-level) |
| V5 Input Validation | Yes | Zod v4 validates all config/secrets file input at startup |
| V6 Cryptography | No | No crypto in Phase 1; secrets stored in plaintext (acknowledged single-user trade-off per D-11) |

### Known Threat Patterns for This Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| secrets.json accidentally committed | Information Disclosure | `.gitignore` must cover entire `~/.config/` path or confirm it is outside repo root |
| API response leaking secrets object | Information Disclosure | Hono routes return ONLY what the client needs — never pass entire config/secrets object to JSON response |
| Config file injection (malicious config.json) | Tampering | Zod `.parse()` with strict schemas rejects unexpected keys via `z.object().strict()` or passthrough |
| Path traversal in config directory creation | Elevation of Privilege | Use `homedir()` from Node `os` module — never accept path from user input for the config dir |
| Unhandled Zod parse error crashes server | Denial of Service | Wrap startup config load in try/catch; emit clear error message + exit(1) |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The mockup HTML (01-mockup.html) uses Inter from Google Fonts — production app should use local Inter or system fallback | Standard Stack / Typography | Google Fonts call in production would be an external network request on load; use CSS font-family fallback stack instead |
| A2 | `write-file-atomic` v8.x API is compatible with Node 20+ ESM `import` | Standard Stack | If it requires CommonJS `require()`, use the native temp+rename pattern instead; verify with `npm view write-file-atomic exports` |
| A3 | `tsx --watch` works correctly with `moduleResolution: nodenext` and `.js` extension imports | Architecture Patterns | If tsx fails to resolve `.js` → `.ts`, switch to `node --watch --import tsx/esm` (Node 22+ only) |

**Note:** A2 and A3 are resolvable at implementation time with a quick test; they are not blockers for planning.

---

## Open Questions (RESOLVED)

1. **Production serving model**
   - What we know: In dev, Vite dev server proxies `/api/*` to Hono. In production, Hono needs to serve the built Vite `dist/` folder.
   - What's unclear: Exact `serveStatic` configuration in Hono for the Vite dist — whether it serves `index.html` for all non-API routes (SPA fallback).
   - Recommendation: Phase 1 is dev-only focus. Defer production serving pattern to a later task; include a note in the plan.
   - **RESOLVED:** Out of scope for Phase 1 — explicitly deferred to a later phase per SKELETON.md (Phase 1 is dev-only, single `npm run dev`). No plan task depends on production static serving.

2. **shadcn/ui component CSS class naming under Tailwind v4**
   - What we know: shadcn v4 update changed color format from HSL to OKLCH and added `data-slot` attributes.
   - What's unclear: Whether the exact `@theme inline` mapping required differs between using `npx shadcn@latest init` on a new project vs. post-init manual patching.
   - Recommendation: Follow the UI-SPEC token structure exactly, run shadcn init, then replace the generated CSS wholesale with the UI-SPEC's `src/index.css` structure.
   - **RESOLVED:** Handled in Plan 01-02 Task 3 — run `shadcn init`, then replace the generated `src/index.css` wholesale with the UI-SPEC Token Reference structure (`:root` + `@media (prefers-color-scheme: light)` + `@theme inline`), removing the `.dark` class. Acceptance criteria grep-gate the `@theme inline` block and the absence of any `.dark{` selector.

---

## Sources

### Primary (HIGH confidence)
- `npm view <pkg> version` — all 19 packages verified on npm registry with creation dates and source repos
- [https://hono.dev/docs/getting-started/nodejs](https://hono.dev/docs/getting-started/nodejs) — Hono Node.js serve() API, port config, graceful shutdown
- [https://vite.dev/config/server-options.html](https://vite.dev/config/server-options.html) — Vite server.proxy configuration
- [https://ui.shadcn.com/docs/installation/vite](https://ui.shadcn.com/docs/installation/vite) — shadcn/ui Vite install process
- [https://ui.shadcn.com/docs/react-19](https://ui.shadcn.com/docs/react-19) — React 19 peer dep flags + workarounds
- [https://ui.shadcn.com/docs/tailwind-v4](https://ui.shadcn.com/docs/tailwind-v4) — shadcn/ui Tailwind v4 changes: @theme inline, OKLCH, removed forwardRef
- [https://tailwindcss.com/docs/upgrade-guide](https://tailwindcss.com/docs/upgrade-guide) — Tailwind v4 migration: @theme directive, @import syntax, dark mode
- [https://tailwindcss.com/docs/dark-mode](https://tailwindcss.com/docs/dark-mode) — Tailwind v4 default dark mode = prefers-color-scheme, no class needed
- [https://tailwindcss.com/docs/theme](https://tailwindcss.com/docs/theme) — @theme inline, CSS variable cascading explanation
- [https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html) — TypeScript 6 breaking changes: strict default, types: [], module: esnext
- [https://motion.dev/docs/react-motion-component](https://motion.dev/docs/react-motion-component) — Framer Motion staggerChildren/delayChildren variants pattern
- [https://motion.dev/docs/react-use-reduced-motion](https://motion.dev/docs/react-use-reduced-motion) — useReducedMotion() API
- [https://hono.dev/docs/guides/middleware](https://hono.dev/docs/guides/middleware) — Hono CORS, logger middleware
- [https://zod.dev/](https://zod.dev/) — Zod v4 API: z.email(), z.record() 2-arg, .parse()

### Secondary (MEDIUM confidence)
- WebSearch: TypeScript 6 breaking changes summary — verified against official release notes above
- WebSearch: shadcn/ui dark mode media-query replace `.dark` class — confirmed consistent with Tailwind v4 docs
- WebSearch: tsx --watch vs node --import tsx comparison — multiple consistent sources

### Tertiary (LOW confidence)
- [A2] write-file-atomic v8 ESM compatibility — verified package exists and is maintained by npm org; ESM exports not inspected at research time

---

## Metadata

**Confidence breakdown:**
- Standard Stack: HIGH — all packages verified on npm registry with exact versions
- Architecture: HIGH — Hono + Vite proxy pattern verified via official docs
- Tailwind v4 + shadcn: HIGH — verified via official shadcn.com and tailwindcss.com docs
- TypeScript 6 changes: HIGH — verified via official TypeScript 6.0 release notes
- Framer Motion stagger: HIGH — verified via motion.dev official docs
- Pitfalls: HIGH — derived from official doc behaviors and confirmed by multiple sources

**Research date:** 2026-06-12
**Valid until:** 2026-07-12 (stable libraries; Tailwind v4/shadcn may have point releases)
