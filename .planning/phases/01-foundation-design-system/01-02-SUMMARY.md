---
phase: 01-foundation-design-system
plan: "02"
subsystem: client-design-system
tags: [vite, react, tailwind-v4, shadcn-ui, css-tokens, dark-mode, shimmer, typescript]
dependency_graph:
  requires:
    - server/index.ts (Plan 01 — Hono BFF running at :4000)
    - vitest.config.ts (Plan 01 — test infra, jsdom env for client tests)
    - tsconfig.json (Plan 01 — root TS base config)
  provides:
    - client/src/index.css (full design-token reference, dark-first theming, @theme inline, shimmer)
    - client/vite.config.ts (Vite config with /api proxy to :4000, no rewrite)
    - client/tsconfig.app.json (bundler moduleResolution, vite/client types, @/* paths)
    - client/src/lib/utils.ts (cn() helper — clsx + tailwind-merge)
    - client/src/components/ui/ (7 shadcn primitives: card, badge, button, skeleton, separator, scroll-area, tooltip)
    - client/components.json (shadcn config pointing to src/index.css, cssVariables true)
  affects:
    - Plan 01-03 (dashboard shell renders against these tokens and components)
tech_stack:
  added:
    - "react@19.2.7"
    - "react-dom@19.2.7"
    - "@tanstack/react-query@5.101.0"
    - "zustand@5.0.14"
    - "framer-motion@12.40.0"
    - "tailwindcss@4.3.1"
    - "@tailwindcss/vite@4.3.1"
    - "vite@8.0.16"
    - "@vitejs/plugin-react@6.0.2"
    - "clsx@^2.1.1"
    - "tailwind-merge@^3.3.1"
    - "lucide-react@^1.18.0 (shadcn CLI)"
    - "class-variance-authority@^0.7.1 (shadcn CLI)"
    - "@radix-ui/* (shadcn CLI — scroll-area, separator, tooltip)"
  patterns:
    - Dark-first CSS custom properties on :root; light overrides via @media (prefers-color-scheme: light) — no .dark class, no JS toggle
    - Tailwind v4 @theme inline mapping --color-* to var(--*) so shadcn utilities resolve
    - CSS-native @keyframes shimmer for skeleton loading (disabled under prefers-reduced-motion)
    - shadcn/ui CLI-installed components copied into repo (not a package dependency)
    - Vite server.proxy /api → :4000 without path rewrite (Hono mounted at /api/*)
    - TypeScript bundler moduleResolution for client; paths in both tsconfig.json and tsconfig.app.json so shadcn CLI resolves @/* correctly
key_files:
  created:
    - client/package.json
    - client/package-lock.json
    - client/vite.config.ts
    - client/tsconfig.json
    - client/tsconfig.app.json
    - client/index.html
    - client/components.json
    - client/src/main.tsx
    - client/src/index.css
    - client/src/lib/utils.ts
    - client/src/components/ui/card.tsx
    - client/src/components/ui/badge.tsx
    - client/src/components/ui/button.tsx
    - client/src/components/ui/skeleton.tsx
    - client/src/components/ui/separator.tsx
    - client/src/components/ui/scroll-area.tsx
    - client/src/components/ui/tooltip.tsx
  modified:
    - client/src/test-setup.ts (already contained jest-dom import from Plan 01)
decisions:
  - "client/tsconfig.json includes full compilerOptions (with @/* paths) in addition to the references array — required so the shadcn CLI can resolve @/components to src/components; tsconfig.app.json also retains paths for Vite/TS build"
  - "shadcn init used base-nova style initially but components.json reset to default style — base-nova placed files under client/@/components/ (literal path) instead of resolving the @ alias"
  - "index.css restored after shadcn init — shadcn injected @import tw-animate-css, @import shadcn/tailwind.css, @custom-variant dark, and a .dark block; replaced wholesale with UI-SPEC binding version"
  - "client/package-lock.json committed alongside package.json for reproducible installs in subsequent waves"
metrics:
  duration_minutes: 6
  completed_date: "2026-06-13"
  tasks_completed: 3
  files_created: 17
---

# Phase 01 Plan 02: Vite Client Scaffold + Design System Summary

**One-liner:** Vite 8 + React 19 client scaffold with full dark-first CSS design token reference (oklch, no hex), Tailwind v4 @theme inline wiring, CSS shimmer keyframe, and 7 CLI-installed shadcn/ui primitives.

## What Was Built

This plan establishes the complete client-side visual foundation:

- **Client scaffold**: `client/package.json` with React 19.2.7, TanStack Query 5.101.0, Zustand 5.0.14, Framer Motion 12.40.0, Tailwind 4.3.1. Split TypeScript config (tsconfig.json + tsconfig.app.json) with `moduleResolution: bundler` and `vite/client` types. `client/vite.config.ts` with react + tailwindcss plugins, `@` alias to `./src`, and `/api` proxy to `http://localhost:4000` with no path rewrite.

- **Design token CSS** (`client/src/index.css`, 146 lines): Dark-canonical values for all tokens on `:root` — surface (background, foreground, card, muted, border, input, popover), accent (primary, secondary, accent, ring), status (up/down/paused/unknown), radius (4px/8px/12px/9999px), shadow (panel + elevated), spacing (4px–64px scale), and typography scale (11px–20px). Light overrides applied exclusively via `@media (prefers-color-scheme: light)` — no `.dark` class anywhere. `@theme inline` block maps every shadcn color token (`--color-background: var(--background)` etc.) so shadcn utilities resolve correctly under Tailwind v4.

- **Shimmer keyframe**: CSS-native `@keyframes shimmer` animating `background-position: -200% 0 → 200% 0` with 1.5s ease-in-out infinite loop. `.shimmer` class uses an `oklch()` relative-color gradient over `var(--muted)`. Disabled completely under `@media (prefers-reduced-motion: reduce)`.

- **shadcn/ui components**: All 7 plan-required primitives installed via `npx shadcn@latest add` into `client/src/components/ui/`: card, badge, button, skeleton, separator, scroll-area, tooltip. `components.json` points to `src/index.css` with `cssVariables: true`, default style, official shadcn registry only.

- **cn() utility**: `client/src/lib/utils.ts` — clsx + tailwind-merge helper used by all shadcn components.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] shadcn init placed components in `client/@/components/ui/` (literal path) instead of `client/src/components/ui/`**
- **Found during:** Task 3
- **Issue:** `npx shadcn@latest init --defaults` used the `base-nova` style. With this style, the shadcn CLI treated the `@/components` alias in `components.json` as a literal relative path (`client/@/components/`) instead of resolving the `@` TypeScript path alias to `src/`. Components were created in the wrong location.
- **Fix:** (a) Changed `components.json` style from `base-nova` to `default`; (b) Added `compilerOptions.paths` to `client/tsconfig.json` (the file the shadcn CLI reads) in addition to `tsconfig.app.json` — without paths in the root tsconfig, the CLI couldn't resolve `@/*` → `./src/*`; (c) Removed the incorrectly placed `client/@/` directory; (d) Re-ran `npx shadcn@latest add` with `--overwrite`, components now in `client/src/components/ui/`.
- **Files modified:** `client/tsconfig.json`, `client/components.json`

**2. [Rule 2 - Missing Critical Functionality] shadcn init clobbered index.css with .dark-class CSS and extra imports**
- **Found during:** Task 3 (predicted by Pitfall 1 in RESEARCH.md)
- **Issue:** After `shadcn init`, `client/src/index.css` was modified to prepend `@import "tw-animate-css"`, `@import "shadcn/tailwind.css"`, `@import "@fontsource-variable/geist"`, a `@custom-variant dark (&:is(.dark *))` line, and append a new `:root` block with default shadcn values plus a `.dark { ... }` class with hardcoded dark values. This violated UX-04 (dark-first via OS media query, no `.dark` class) and UX-08 (no hex).
- **Fix:** Restored `client/src/index.css` wholesale to the Task 2 media-query version after each shadcn operation. Verified no `.dark {` selector remains. The `@custom-variant dark` line was also removed.
- **Files modified:** `client/src/index.css` (restored)

## Threat Surface Scan

No new threat surface beyond the plan's documented STRIDE register:
- T-02-01 (BFF boundary): Vite proxy correctly routes `/api` to `:4000` with no path rewrite — browser cannot call external APIs directly.
- T-02-02 (shadcn init overwriting CSS): Mitigated — index.css restored and verified after init (grep gate confirms no `.dark {` selector).
- T-02-03 (third-party registry): Only the official `https://ui.shadcn.com` registry used; `components.json` has no `registries` entries.

## Known Stubs

`client/src/main.tsx` renders a temporary placeholder `<App>` component ("dailydash — loading…"). This is intentional — Plan 01-03 replaces it with the full dashboard shell. The placeholder does not flow to any data rendering.

## Self-Check

- `client/src/index.css` — FOUND
- `client/vite.config.ts` — FOUND
- `client/tsconfig.app.json` — FOUND
- `client/src/lib/utils.ts` — FOUND
- `client/src/components/ui/card.tsx` — FOUND
- `client/src/components/ui/badge.tsx` — FOUND
- `client/src/components/ui/button.tsx` — FOUND
- `client/src/components/ui/skeleton.tsx` — FOUND
- `client/src/components/ui/separator.tsx` — FOUND
- `client/src/components/ui/scroll-area.tsx` — FOUND
- `client/src/components/ui/tooltip.tsx` — FOUND
- Commit 01f71b1 (Task 1 scaffold) — FOUND
- Commit 60071ea (Task 2 CSS) — FOUND
- Commit 05173ab (Task 3 shadcn) — FOUND

## Self-Check: PASSED
