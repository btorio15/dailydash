# Walking Skeleton — dailydash

**Phase:** 1
**Generated:** 2026-06-13

## Capability Proven End-to-End

A user runs a single `npm run dev` command and opens `http://localhost:5173` to see a themed, cohesive 7-panel dashboard shell that — on load — calls the local Hono backend (`GET /api/load`), which atomically reads and writes `lastOpenedAt` to a real file on disk (`~/.config/dailydash/state.json`), proving the full BFF + design-system stack without any external API.

## Architectural Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Architecture | BFF (Backend-for-Frontend): Vite/React frontend + Hono backend on localhost | Browser must never hold secrets or call external APIs directly; all third-party traffic goes through `/api/*` (FND-02). Locked by CLAUDE.md / ROADMAP. |
| Frontend framework | React 19.2.7 + Vite 8.0.16 + TypeScript 6.0.3 | Locked stack. Vite `server.proxy` forwards `/api/*` to Hono in dev (no CORS); fastest HMR. |
| Backend framework | Hono 4.12.25 on `@hono/node-server` 2.0.4 (Node 20+) | Ultralight TS-first local server; mounts all routes under `/api/*`. |
| Data layer (Phase 1) | JSON files under `~/.config/dailydash/` — `config.json`, `secrets.json`, `state.json`; Zod 4 validation at startup; `write-file-atomic` for state | D-12: JSON now, SQLite later. **No better-sqlite3 / Drizzle in Phase 1.** SQLite + Drizzle deferred to Phase 2 (uptime event history). |
| Secrets | Plain `~/.config/dailydash/secrets.json` outside the repo tree; never git-tracked; never in any API response | D-11 overrides CLAUDE.md keyring-node recommendation — single-user local tool, lowest friction (FND-03). Split config: prefs in `config.json`, keys/tokens in `secrets.json` (D-13). |
| Auth | None in Phase 1 (single-user local tool). Google OAuth introduced in Phase 4 only. | No user accounts; out of scope per REQUIREMENTS.md. |
| Theming | Dark-first CSS-variable tokens; light via `@media (prefers-color-scheme: light)`; NO `.dark` class, NO manual toggle | D-04: OS preference is the sole switch (UX-04). shadcn's generated `.dark` CSS replaced wholesale with the media-query structure from 01-UI-SPEC. |
| Styling | Tailwind v4 (`@tailwindcss/vite`, no `tailwind.config.js`) + shadcn/ui (CLI-copied) + `@theme inline` token wiring | Tokens are the single visual source of truth (UX-08); `@theme inline` makes shadcn utilities resolve. |
| Animation | Framer Motion 12.40.0 (entrance stagger) + CSS `@keyframes shimmer` (skeletons) | D-08/D-09/D-10: subtle 150-250ms motion, per-mount entrance, shimmer skeletons. |
| State | TanStack Query 5 (server state / `/api` polling) + Zustand 5 (UI-only state) | Clean separation; server state never duplicated into Zustand. |
| Provider contract | `PanelProvider<TData>` + `PanelResponse<TData>` in `server/providers/types.ts` | The uniform seam every Phase 2-5 panel implements (fetch / getOrFetch / lastFetchedAt). |
| Deployment target | Local-only; `npm run dev` runs the full stack via `concurrently` (Vite + `tsx --watch` Hono) | Local web app in a browser tab — no cloud, no Electron, no Next.js. Production static-serve pattern deferred (RESEARCH Open Question 1). |
| Directory layout | Monorepo: `client/` (Vite/React) + `server/` (Hono) under one repo root; root `package.json` holds dev/build/test scripts | RESEARCH "Recommended Project Structure". Split tsconfig: client `moduleResolution: bundler`, server `nodenext`. |

## Stack Touched in Phase 1

- [x] Project scaffold — monorepo root, client (Vite/React/TS), server (Hono), Tailwind v4, shadcn/ui, Vitest test runner (Plan 01 + 02)
- [x] Routing — real Hono routes `GET /api/status` and `GET /api/load`; Vite `/api` proxy to :4000 (Plan 01 + 02)
- [x] "Database" (file persistence) — real read AND real write: `GET /api/load` reads `state.json` and atomically writes a fresh `lastOpenedAt` (Plan 01)
- [x] UI — themed shell with 7 placeholder panels wired to `GET /api/load` via TanStack Query on mount (Plan 03)
- [x] Run command — single `npm run dev` starts the full local stack (documented + human-verified in Plan 03)

## Out of Scope (Deferred to Later Slices)

- **SQLite + Drizzle persistence** — deferred to Phase 2 (uptime down/recovery event history needs queries). Phase 1 stays JSON-only.
- **Any real panel data** — all 7 panels are header + shimmer placeholders only. No UptimeRobot, Gmail, Calendar, Weather, Agents, or Notes data.
- **Google OAuth / any external API call** — introduced in Phase 4 (highest-risk). No `googleapis`, no `@anthropic-ai/sdk`, no UptimeRobot fetch in Phase 1.
- **macOS Keychain / keyring-node** — explicitly replaced by file-based `secrets.json` (D-11).
- **Production static-serve model** — Hono serving the built Vite `dist/` (SPA fallback) is deferred; Phase 1 is dev-focused (RESEARCH Open Question 1).
- **Per-panel live data states** — loading/empty/error/last-updated/refresh behaviors (UX-01/02/03) are designed in the shell contract but exercised per-panel in Phases 2-5.
- **Recharts usage** — installed/available per stack but not used in the Phase 1 shell.

## Subsequent Slice Plan

Each later phase adds one vertical slice on top of this skeleton without altering its architectural decisions:

- **Phase 2 — Uptime Panel:** First real provider implementing `PanelProvider`; UptimeRobot batched fetch + 60s backend cache; "since you last opened" digest (introduces SQLite + Drizzle for event history). Proves the full external-API-to-cache-to-panel loop.
- **Phase 3 — Filesystem Panels:** Agents (`~/.claude/jobs/`) and Project Notes (`.planning/STATE.md`, `TODO.md`) providers — filesystem only, no OAuth, exercising graceful schema-validation degradation.
- **Phase 4 — Google OAuth + Email + Calendar:** One-time OAuth on localhost (consent screen published to "In production"); Gmail triage + Calendar read. Highest-risk phase.
- **Phase 5 — Weather + Quick Links + Polish:** open-meteo + ip-api weather, config-driven quick links, full 7-panel layout polish.
