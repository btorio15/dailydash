---
quick_id: 260620-ouj
slug: add-production-start-path-hono-serves-cl
date: 2026-06-20
status: complete
commit: 087f8b0
---

# Quick Task 260620-ouj — Summary

**One-liner:** The Hono server now also serves the built frontend, so dailydash runs as a single process on http://localhost:4000 outside `npm run dev`.

## What changed
- **server/app.ts** — imported `serveStatic` from `@hono/node-server/serve-static` (already installed, zero new packages). After all `/api` route registrations:
  - `app.use('*', serveStatic({ root: './client/dist' }))` serves real static assets.
  - `app.get('*', …)` SPA fallback returns `index.html` for any non-`/api/` GET so client-side routes resolve.
  - API routes are registered first, so for `/api/*` an API handler returns before the static middleware runs — API precedence preserved. If `client/dist` is absent (dev/tests), the middleware no-ops.
- **package.json** — added `"start": "npm run build && tsx server/index.ts"` and `"serve": "tsx server/index.ts"`. dev/build/test/todo-sync unchanged.

## How to run it now
- **Daily use:** `npm start` (builds, then serves) → open **http://localhost:4000**. One process, one port, no Vite/HMR.
- **Re-run without rebuilding:** `npm run serve` (after a prior `npm run build`).
- **Dev (unchanged):** `npm run dev` (Vite :5173 + Hono :4000 with HMR).

## Verification (all pass)
- `npm run build` — succeeds.
- `npm run serve` then: `/` → index.html shell; `/api/destination` → JSON (Valletta); deep route `/trips/foo` → 200 + index.html (SPA fallback); `/assets/index-*.js` → 200 `text/javascript`; `/api/destination/image` → 200 `image/jpeg`.
- `npx vitest run` — **342/342** green (no regression from the static-serving addition).
- Zero new packages.

## Notes
- The UI is now same-origin with the API (both :4000), so no CORS is needed for the served frontend (the existing `/api/*` CORS rule for the Vite dev origin is harmless and left in place for `npm run dev`).
