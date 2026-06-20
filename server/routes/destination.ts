import { Hono } from 'hono'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
import type { PanelResponse } from '../providers/types.js'
import type { DestinationData } from '../providers/destination.js'
import { destinationProvider, safeAttachmentPath } from '../providers/destination.js'
import { loadConfig } from '../config/loader.js'

// Re-export safeAttachmentPath so route tests can import from either location
export { safeAttachmentPath }

// Default vault path — must use homedir(), never a literal username (Pitfall 8)
const DEFAULT_VAULT_PATH = join(homedir(), 'Documents', 'ObsidianVault')

function mimeForExt(filename: string): string {
  if (/\.png$/i.test(filename)) return 'image/png'
  if (/\.webp$/i.test(filename)) return 'image/webp'
  return 'image/jpeg'
}

export const destinationRoute = new Hono()

// GET /destination — JSON panel data envelope
destinationRoute.get('/destination', async (c) => {
  const response: PanelResponse<DestinationData | null> = {
    data: null,
    lastFetchedAt: null,
    error: null,
  }

  try {
    // D-12: maxAgeMs=0 — filesystem reads are cheap, always fetch fresh
    const data = await destinationProvider.getOrFetch(0)
    response.data = data
    response.lastFetchedAt = destinationProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    // T-03-08: use only err.message; no stack/path beyond the message
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }

  return c.json(response)
})

// GET /destination/image — serve the current hero image with two-layer path guard
destinationRoute.get('/destination/image', async (c) => {
  try {
    const config = loadConfig()
    const vaultPath = config.vaultPath ?? DEFAULT_VAULT_PATH
    const attachmentsDir = resolve(join(vaultPath, 'Attachments'))

    // Resolve the current destination to get the slug
    const data = await destinationProvider.getOrFetch(0)
    if (!data?.slug) return c.notFound()

    const filename = `${data.slug}-1.jpg`
    const safePath = safeAttachmentPath(attachmentsDir, filename)
    if (!safePath || !existsSync(safePath)) return c.notFound()

    const buf = readFileSync(safePath)
    return new Response(buf, {
      headers: {
        'Content-Type': mimeForExt(filename),
        'Cache-Control': 'no-store',
      },
    })
  } catch {
    // T-03-08: never leak filesystem path or stack trace
    // Return 404 (not 500) — the image is optional, a broken image route
    // should not signal a server error to the client
    return c.notFound()
  }
})
