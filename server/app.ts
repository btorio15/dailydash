import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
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

export default app
