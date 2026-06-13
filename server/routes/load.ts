import { Hono } from 'hono'
import { readFileSync, existsSync } from 'node:fs'
import writeFileAtomic from 'write-file-atomic'
import { AppStateSchema } from '../config/schemas.js'
import { CONFIG_PATH } from '../config/loader.js'

export const loadRoute = new Hono()

loadRoute.get('/load', async (c) => {
  // Read existing state — {} if absent
  const rawState = existsSync(CONFIG_PATH.state)
    ? JSON.parse(readFileSync(CONFIG_PATH.state, 'utf-8'))
    : {}
  const prevState = AppStateSchema.parse(rawState)

  // Capture prior value before overwriting
  const prevLastOpenedAt = prevState.lastOpenedAt ?? null

  // Write updated state atomically (T-01 — no corruption on crash)
  const newState = { ...prevState, lastOpenedAt: new Date().toISOString() }
  await writeFileAtomic(CONFIG_PATH.state, JSON.stringify(newState, null, 2))

  // CRITICAL: Return ONLY lastOpenedAt — never the secrets object (T-01-02, FND-03)
  return c.json({ lastOpenedAt: prevLastOpenedAt })
})
