import type { PanelProvider } from './types.js'

// ─── Public types (consumed by route + client hook shape) ────────────────────

export interface DestinationData {
  city: string            // e.g. "Valletta"
  country: string         // e.g. "Malta" (wikilink-stripped)
  hook: string            // first `>` blockquote line in the note body
  imageAvailable: boolean // true iff Attachments/<slug>-1.jpg exists
  slug: string            // e.g. "valletta-malta"
}

// ─── Path-traversal guard (exported for unit testing) ────────────────────────

/**
 * Layer 1: filename allowlist regex — only slug-based image filenames pass.
 * Layer 2: resolve() + startsWith(attachmentsDir + sep) containment check.
 *
 * Returns the absolute resolved path on success, or null if the guard fails.
 * Stub implementation — real guard lands in Task 2 (route implementation).
 */
export function safeAttachmentPath(
  _attachmentsDir: string,
  _filename: string,
): string | null {
  // CONTRACT STUB — implemented in server/routes/destination.ts Task 3
  return null
}

// ─── Provider class ───────────────────────────────────────────────────────────

export class DestinationProvider implements PanelProvider<DestinationData | null> {
  readonly id = 'destination'
  lastFetchedAt: Date | null = null

  async fetch(): Promise<DestinationData | null> {
    throw new Error('not implemented')
  }

  // D-12: no cache — filesystem reads are cheap
  async getOrFetch(_maxAgeMs: number): Promise<DestinationData | null> {
    return this.fetch()
  }
}

// A4: Singleton export — never re-instantiate per request
export const destinationProvider = new DestinationProvider()
