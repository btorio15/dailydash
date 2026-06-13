# Stack Research

**Domain:** Local personal web dashboard — single user, single machine, browser UI, multiple third-party API integrations, local filesystem reads, OAuth with token persistence
**Researched:** 2026-06-12
**Confidence:** HIGH (all versions verified via npm registry; rationale cross-checked against official docs and ecosystem searches)

---

## Architecture Decision: Why Not a Pure SPA

This project **cannot** be a browser-only SPA. Three hard blockers:

1. **OAuth refresh tokens cannot be stored safely in the browser.** Google issues long-lived refresh tokens for Gmail/Calendar access. Storing them in `localStorage` exposes them to any JS running on the page. The browser has no secure credential store. The industry solution is a BFF (Backend for Frontend) that holds tokens in server-side storage and handles the OAuth callback itself — the browser never sees the refresh token.

2. **Filesystem access is a first-class requirement.** Reading `~/.claude/jobs/` and project `TODO.md`/`.planning/STATE.md` files is not possible from a browser. The `File System Access API` requires the user to explicitly open each file; it cannot scan directories on a timer. A Node.js backend process has unrestricted filesystem access.

3. **API secrets (UptimeRobot API key, Anthropic API key) cannot live in the browser.** Anything in a browser bundle is readable. These must stay on the server side.

**Conclusion:** The project needs a local Node.js backend + a browser frontend, running as a pair on `localhost`. This is the BFF pattern applied to a local personal tool.

---

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| **React** | 19.2.7 | UI component tree | Industry standard for component-based UIs. React 19 concurrent features reduce jank on panel refreshes. No reason to pick anything else for a single-dev project in 2025. |
| **Vite** | 8.0.16 | Frontend bundler + dev server | Fastest HMR in the ecosystem, trivial TypeScript/JSX support, built-in `server.proxy` for forwarding API calls to the Hono backend in dev — no CORS config needed in dev. |
| **TypeScript** | 6.0.3 | Type safety across front and back | Single dev means no second pair of eyes catching typos; TypeScript pays for itself immediately. Both Vite and Hono are TypeScript-native. |
| **Hono** | 4.12.25 | Local Node.js backend | Ultralight (< 14KB), TypeScript-first, built-in middleware (CORS, JWT, static files), idiomatic on Node 18+. Purpose-built for small-to-medium APIs. Express is larger and carries 2010-era TS friction. Hono's `@hono/node-server` adapter makes it a drop-in local HTTP server. |
| **shadcn/ui** | (CLI-installed) | UI component library | Not a package — components are copied into your repo via `npx shadcn@latest add`. Built on Radix UI + Tailwind. Gives production-quality cards, badges, dropdowns, sheets. For a daily-use dashboard UI this is the correct choice: full ownership of the code, Tailwind-compatible theming, no version-lock. Supports Tailwind v4 + React 19. |
| **Tailwind CSS** | 4.3.1 | Utility-first styling | Pairs with shadcn/ui. Tailwind v4 uses a `@tailwindcss/vite` plugin (no `tailwind.config.js` required), zero-config dark mode via CSS variables. Better DX than v3 for new projects. |

### Database / Local Persistence

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| **better-sqlite3** | 12.10.0 | Local SQLite database driver | Synchronous, zero-overhead, file-backed. A single `.db` file is the right persistence model for a local app that never runs in the cloud. Survives process restarts with no daemon. |
| **Drizzle ORM** | 0.45.2 | Type-safe SQL query builder over better-sqlite3 | Adds typed schemas, auto-generated migrations (`drizzle-kit`), and a SQL-like query API. Drizzle uses better-sqlite3 as its driver — you keep the speed while getting schema safety. Drastically reduces "is this column name right?" bugs. |
| **drizzle-kit** | 0.31.10 | Migration CLI | `drizzle-kit generate` + `drizzle-kit migrate` from the same schema file. No separate migration files to manage by hand. |

### Data Fetching / Client State

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| **TanStack Query (React Query)** | 5.101.0 | Server-state management, polling, caching | `refetchInterval` is the perfect primitive for the dashboard's per-panel refresh needs (uptime: every 30s; weather: every 10min; email: every 5min). Handles loading/error states, background refetch on window focus, and deduplication of concurrent fetches. Zero boilerplate compared to hand-rolling `setInterval` + `useState`. |
| **Zustand** | 5.0.14 | Client-side UI state | Tiny (< 1KB), no provider required, no boilerplate. Correct choice for UI-only state: "last opened" timestamp shown in the UI, panel collapse states, quick-links list, active panel filter. Does NOT duplicate server state — that lives in TanStack Query. |

### Third-Party API Clients

| Library | Version | Purpose | Notes |
|---------|---------|---------|-------|
| **googleapis** | 173.0.0 | Gmail (v1) + Google Calendar (v3) OAuth client | Official Google Node.js client. Handles OAuth2 code exchange, automatic access-token refresh using the stored refresh token, and typed API methods for `gmail.users.messages.list`, `calendar.events.list`, etc. The `OAuth2Client` class is the correct class to hold tokens on the backend. |
| **@anthropic-ai/sdk** | 0.104.1 | Claude API for email summarization | Official TypeScript SDK. `client.messages.create()` with `claude-3-5-haiku-20241022` is the cost-effective choice for bulk email summarization (fast, cheap). Call this server-side only — API key never touches the browser. |

### Secret / Credential Storage

| Approach | Details | Why |
|----------|---------|-----|
| **keyring-node** | v1.0.1 | `keyring-node` is a 100%-compatible `keytar` replacement built on `keyring-rs` via NAPI. `keytar` (the original) is deprecated and unmaintained. `keyring-node` uses the macOS Keychain natively. Store: UptimeRobot API key, Anthropic API key, Google refresh token. Never store these in `.env` files committed to git or in the SQLite DB in plaintext. |
| **`.env` file (gitignored)** | fallback only | Acceptable for a truly local-only tool as a fallback path during first-run setup before the keychain write completes. Must be in `.gitignore`. |
| **SQLite DB** | for OAuth token metadata only | Store `access_token` (short-lived, 1h TTL) and `token_expiry_ts` in the DB. The `refresh_token` (long-lived, sensitive) goes in the keychain via keyring-node. |

### Scheduling / Background Refresh

| Library | Version | Purpose | Notes |
|---------|---------|---------|-------|
| **node-cron** | 4.2.1 | Server-side scheduled jobs | Cron syntax scheduler for Node.js. Used for: writing the "last opened" record, polling agent HTTP endpoints on a schedule, pre-warming weather/uptime caches. TanStack Query handles browser-side polling; node-cron handles backend-side jobs that run regardless of browser tab focus. |

### Weather / Location

| Service | Auth | Usage |
|---------|------|-------|
| **open-meteo** (https://open-meteo.com) | None required | Free, no API key, no sign-up, 10K calls/day free. Returns hourly/daily forecasts by lat/lng. Plain `fetch` call from the backend. |
| **ip-api.com** (http://ip-api.com/json) | None required | Free geo-IP: pass no query param and it returns lat/lng for the server's outbound IP. 45 req/min limit — fine for a local app polling once per session. **HTTP only** (not HTTPS on free tier) — call from the backend, not the browser. |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| **concurrently** | 10.0.3 | Run Vite dev server + Hono backend simultaneously | `concurrently "vite" "node --watch server/index.ts"` — one terminal for full-stack dev. |
| **tsx** (or `ts-node`) | latest | Run TypeScript backend files directly | `node --import tsx/esm server/index.ts` — no manual tsc step for the backend in dev. Use `tsx` over `ts-node` for ESM compatibility. |
| **Recharts** | 3.8.1 | Charts for uptime history visualization | React-native SVG charting library. Use for the uptime history sparklines/bar charts. Lighter than Chart.js, typed, integrates cleanly with shadcn theming. |
| **Framer Motion** | 12.40.0 | Panel animations | Worth including for a daily-use dashboard: fade-in on load, stagger panel animations, smooth status badge transitions. The polish it provides is meaningful when you look at this UI every day. |
| **Lucide React** | (installed with shadcn/ui) | Icon set | shadcn/ui's default icon library. Consistent, tree-shakeable SVG icons. |

---

## Installation

```bash
# Bootstrap frontend (Vite + React + TypeScript)
npm create vite@latest client -- --template react-ts
cd client && npm install

# Tailwind v4 + shadcn/ui
npm install tailwindcss @tailwindcss/vite
npx shadcn@latest init

# Backend
mkdir server && cd server
npm init -y
npm install hono @hono/node-server

# Client state & data fetching (in client)
npm install @tanstack/react-query zustand

# Database (in server)
npm install drizzle-orm better-sqlite3
npm install -D drizzle-kit @types/better-sqlite3

# Google APIs + Anthropic (in server)
npm install googleapis @anthropic-ai/sdk

# Keychain secret storage (in server)
npm install keyring-node

# Scheduler (in server)
npm install node-cron

# Charts + animation (in client)
npm install recharts framer-motion

# Dev tools
npm install -D concurrently tsx
```

---

## Alternatives Considered

| Recommended | Alternative | Why Not |
|-------------|-------------|---------|
| Hono | Express 5 | Express is fine but heavier, older TypeScript story, no built-in middleware suite. Hono is a better greenfield choice for a new local project in 2026. |
| Hono | Next.js (full-stack) | Next.js is cloud-first — its API routes, image optimization, and ISR are all designed for Vercel/cloud deployment. App Router adds complexity for a project that has no SSR or SEO needs. Vite + Hono gives the same result with far less config. |
| Hono | Fastify | Fastify is excellent but adds schema-validation ceremony (JSON Schema). Unnecessary for a personal local tool. |
| Drizzle + better-sqlite3 | Prisma + SQLite | Prisma has a Rust engine binary (~50MB), cold-start overhead, and is designed for cloud/Postgres. Drizzle is TypeScript-native, zero binary overhead, and its better-sqlite3 integration is synchronous — perfect for a local app. |
| Drizzle + better-sqlite3 | JSON file (lowdb/conf) | JSON files do not support concurrent writes safely, have no query language, and get unwieldy once you need to store event histories, token metadata, and log entries. SQLite is the right local persistence primitive. |
| TanStack Query | SWR | TanStack Query v5 has richer polling controls (`refetchIntervalInBackground`, function-based intervals) and better DevTools. SWR is simpler but less capable for a multi-panel polling dashboard. |
| Zustand | Jotai | Both are fine. Zustand wins here because UI state needs to be updated from outside React (e.g. a WebSocket message or node-cron callback could theoretically update Zustand store). Jotai's atomic model is optimized for component-local state. |
| keyring-node | dotenv / .env file only | `.env` files are plaintext on disk and frequently get accidentally committed. The macOS Keychain is encrypted and access-controlled. keyring-node is a direct `keytar` replacement with no API differences. |
| keyring-node | Original keytar | keytar is deprecated and unmaintained (archived on GitHub). keyring-node is the maintained NAPI-based successor. |
| open-meteo | OpenWeatherMap, WeatherAPI | open-meteo requires no API key and has no free-tier limit gotchas. For a personal local tool, the zero-friction setup is clearly correct. |
| React 19 + Vite | Solid.js, Svelte | shadcn/ui and TanStack Query target React. The ecosystem depth around React dashboard UIs is unmatched. |

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| **Pure SPA (no backend)** | Cannot hold OAuth refresh tokens securely, cannot read `~/.claude/jobs/`, cannot hide API keys. Browser is a hostile environment for secrets. | Vite frontend + Hono backend on localhost |
| **Electron** | Overkill for a "open in browser" local tool. Adds 200MB to the install, a separate JS runtime, and significant packaging complexity. The requirement is just a web app in a browser tab. | Vite + Hono local server, opened at `http://localhost:3000` |
| **Next.js** | Designed for server-rendered cloud deployment. App Router, RSC, ISR, edge functions, image optimization — all irrelevant for this use case. Adds complexity and couples you to Vercel defaults. | Vite (frontend) + Hono (backend) |
| **Original keytar** | Archived/deprecated, no longer maintained by Atom/GitHub team. NAPI bindings will fail on newer Node/macOS versions. | keyring-node (100% API-compatible drop-in) |
| **Prisma** | Rust binary engine (~50MB), slow cold starts, designed for cloud/Postgres workflows. Overkill for a local SQLite store with simple schemas. | Drizzle ORM + better-sqlite3 |
| **Redux Toolkit** | 150KB+ dependency, significant boilerplate, designed for complex shared application state. This project's UI state is minimal. | Zustand (< 1KB) |
| **Socket.IO / WebSockets** | Not needed. TanStack Query's `refetchInterval` handles all "live" data needs via HTTP polling. WebSocket infrastructure adds complexity without benefit for data that refreshes on 30s-10min intervals. | TanStack Query `refetchInterval` |
| **Cloud secret managers (Vault, AWS Secrets Manager)** | The project is explicitly local-only. Cloud secret managers add external dependencies that defeat the purpose of keeping data private on the owner's machine. | keyring-node (macOS Keychain) |

---

## Project Layout (Monorepo)

```
dailydash/
  client/          # Vite + React + shadcn/ui frontend
    src/
      panels/      # One directory per dashboard panel
      components/  # Shared shadcn/ui-derived components
      lib/
        query.ts   # TanStack Query client setup
        store.ts   # Zustand store
  server/          # Hono Node.js backend
    src/
      routes/      # One file per feature (gmail.ts, uptime.ts, weather.ts, ...)
      lib/
        db.ts      # Drizzle + better-sqlite3 setup
        google.ts  # OAuth2Client singleton
        keychain.ts# keyring-node wrappers
      index.ts     # Server entrypoint
  package.json     # Root with concurrently scripts
```

---

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| React 19.x | TanStack Query 5.x, Zustand 5.x, Framer Motion 12.x, shadcn/ui (Tailwind v4 branch) | All major ecosystem libraries have React 19 support as of early 2025. |
| Tailwind CSS 4.x | shadcn/ui (post Feb 2025 CLI), Vite 6.x via `@tailwindcss/vite` plugin | Tailwind v4 drops `tailwind.config.js`; shadcn/ui CLI initializes v4 automatically. |
| Hono 4.x | Node.js 18.14+, 20+, 22+ | Do not use Node.js < 18. |
| better-sqlite3 12.x | Node.js 18+, 20+, 22+. Native binding — must be built for the installed Node version. | Run `npm rebuild better-sqlite3` if switching Node versions. |
| Drizzle ORM 0.45.x | better-sqlite3 12.x | Drizzle's `drizzle-orm/better-sqlite3` import path is stable. |
| @anthropic-ai/sdk 0.104.x | Node.js 20 LTS+ | Check `engines` field in package.json; Node 20 LTS recommended. |

---

## Sources

- npm registry (`npm view`) — @anthropic-ai/sdk 0.104.1, googleapis 173.0.0, better-sqlite3 12.10.0, hono 4.12.25, react 19.2.7, vite 8.0.16, typescript 6.0.3, @tanstack/react-query 5.101.0, drizzle-orm 0.45.2, tailwindcss 4.3.1, zustand 5.0.14, drizzle-kit 0.31.10, node-cron 4.2.1, recharts 3.8.1, framer-motion 12.40.0, keyring-node 1.0.1 — VERIFIED
- https://hono.dev/docs/getting-started/nodejs — Hono Node.js setup, Node 18+ requirement — VERIFIED
- https://ui.shadcn.com/docs/installation/vite — shadcn/ui Vite install process, Tailwind v4 support — VERIFIED
- https://tanstack.com/query/latest/docs/framework/react/guides/polling — TanStack Query refetchInterval API — VERIFIED
- https://orm.drizzle.team/docs/get-started-sqlite — Drizzle + better-sqlite3 setup — VERIFIED
- https://open-meteo.com — No API key, free non-commercial, lat/lng query — VERIFIED
- https://ip-api.com — No API key geolocation, 45 req/min, HTTP only — VERIFIED
- https://github.com/Brooooooklyn/keyring-node — 100% keytar-compatible, NAPI-based — MEDIUM confidence (GitHub README, no formal docs site)
- keytar npm page + atom/node-keytar GitHub — confirmed deprecated/archived — VERIFIED
- WebSearch: SPA OAuth security analysis, BFF pattern rationale — MEDIUM confidence (multiple consistent sources)
- WebSearch: Hono vs Express 2025 benchmarks, ecosystem comparison — MEDIUM confidence

---
*Stack research for: dailydash — local personal web dashboard*
*Researched: 2026-06-12*
