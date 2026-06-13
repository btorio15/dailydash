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
