---
quick_id: 260620-ouj
slug: add-production-start-path-hono-serves-cl
date: 2026-06-20
---

# Quick Task 260620-ouj: Production run path (single process / port)

## Objective
Let dailydash run outside `npm run dev`. The Hono server (:4000) was API-only and didn't serve the built frontend; there was no `start` script. Make the Hono server serve `client/dist` too so daily use is `npm start` → open http://localhost:4000.

## Tasks
1. **server/app.ts** — after all `/api` route registrations, add `serveStatic` (from `@hono/node-server/serve-static`, already installed) to serve `./client/dist`, plus an SPA fallback that returns `index.html` for non-`/api` GETs. API routes registered first → always take precedence; absent `client/dist` no-ops.
2. **package.json** — add `"start": "npm run build && tsx server/index.ts"` and `"serve": "tsx server/index.ts"`. Existing dev/build/test/todo-sync unchanged.

## Constraints
Zero new packages; BFF unchanged (UI now same-origin, no CORS needed for it); must not break dev mode or the test suite.

## Verify
- `npm run build` ok; serve → `/` returns index.html, `/api/destination` returns JSON, deep route returns index.html (SPA), `/assets/*.js` 200, `/api/destination/image` 200.
- `npx vitest run` stays 342/342.
