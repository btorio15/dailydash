import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { serveStatic } from '@hono/node-server/serve-static'
import { loadRoute } from './routes/load.js'
import { statusRoute } from './routes/status.js'
import { uptimeRoute } from './routes/uptime.js'
import { agentsRoute } from './routes/agents.js'
import { notesRoute } from './routes/notes.js'
import { destinationRoute } from './routes/destination.js'
import { authRoute } from './auth/routes.js'
import { emailRoute } from './routes/email.js'
import { emailModifyRoute } from './routes/email-modify.js'
import { emailPinRoute } from './routes/email-pin.js'
import { labelsRoute } from './routes/labels.js'
import { calendarRoute } from './routes/calendar.js'
import { weatherRoute } from './routes/weather.js'
import { configRoute } from './routes/config.js'

export const app = new Hono()

app.use(logger())
app.use('/api/*', cors({ origin: 'http://localhost:5173' }))

app.route('/api', loadRoute)
app.route('/api', statusRoute)
app.route('/api', uptimeRoute)
app.route('/api', agentsRoute)
app.route('/api', notesRoute)
app.route('/api', destinationRoute)
// authRoute owns the /api prefix internally (routes defined as /api/auth/...)
// so it is mounted at root '/' — this allows direct authRoute.fetch() testing
// with full URLs and still serves at /api/auth/... in the real app.
app.route('/', authRoute)
app.route('/api', emailRoute)
// emailModifyRoute, emailPinRoute, and labelsRoute define full /api prefix internally
// (same pattern as authRoute) so they are mounted at root '/' — allows direct
// route.fetch() tests with full URLs
app.route('/', emailModifyRoute)
app.route('/', emailPinRoute)
app.route('/api', labelsRoute)
app.route('/api', calendarRoute)
app.route('/api', weatherRoute)
app.route('/api', configRoute)

// ── Static client (production / `npm start`) ──────────────────────────────────
// Serve the built frontend so the single Hono server on :4000 hosts BOTH the API
// and the UI (no Vite at runtime). Registered AFTER all /api routes, so API
// handlers always take precedence — for /api/* requests an API handler returns
// first and these never run. In dev (`npm run dev`) the UI is served by Vite on
// :5173 and this is simply unused; if client/dist is absent these no-op (next()).
// Path is relative to cwd (repo root, where the server is launched).
const CLIENT_DIST = './client/dist'
// 1. Real static assets (index.html, /assets/*.js, *.css, favicon, …).
app.use('*', serveStatic({ root: CLIENT_DIST }))
// 2. SPA fallback: any other non-/api GET → index.html so client-side routes load.
app.get('*', (c, next) =>
  c.req.path.startsWith('/api/')
    ? next()
    : serveStatic({ root: CLIENT_DIST, path: 'index.html' })(c, next),
)

export default app
