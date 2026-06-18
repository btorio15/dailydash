/**
 * server/routes/config.ts — GET /api/config
 *
 * Exposes ONLY public (non-secret) config fields to the client:
 *   - quickLinks: the configurable quick-links grid data
 *   - location: optional lat/lng for weather panel override
 *
 * SecretsConfig fields (uptimeRobotApiKey, anthropicApiKey, googleRefreshToken,
 * googleClientId, googleClientSecret) are NEVER returned here (T-05-05).
 *
 * The route is synchronous — loadConfig() is synchronous and cheap.
 * Returns a plain JSON object (NOT the PanelResponse envelope — Quick Links
 * has no polling or error state at the route level).
 */
import { Hono } from 'hono'
import { loadConfig } from '../config/loader.js'

export const configRoute = new Hono()

configRoute.get('/config', (c) => {
  const config = loadConfig()
  // Return ONLY the public (non-secret) subset — never spread full config
  // and never read SecretsConfig (T-05-05 leak guard).
  return c.json({
    quickLinks: config.quickLinks,
    location: config.location,
  })
})
