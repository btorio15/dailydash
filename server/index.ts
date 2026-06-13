import { serve } from '@hono/node-server'
import { app } from './app.js'
import { loadConfig, loadSecrets } from './config/loader.js'

const PORT = 4000

// Validate config + secrets at startup — crash early with a clear message on failure
// (DoS mitigation T-01-04: prevents opaque crash on malformed config)
try {
  loadConfig()
  loadSecrets()
} catch (err) {
  console.error('[dailydash] Fatal: invalid config or secrets file:')
  console.error(err instanceof Error ? err.message : String(err))
  process.exit(1)
}

serve({ fetch: app.fetch, port: PORT }, () => {
  console.log(`[dailydash] Hono server running on http://localhost:${PORT}`)
})
