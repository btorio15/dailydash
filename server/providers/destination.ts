import { readFileSync, existsSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { homedir } from 'node:os'
import type { PanelProvider } from './types.js'
import { loadConfig } from '../config/loader.js'

// ─── Public types (consumed by route + client hook shape) ────────────────────

export interface DestinationData {
  city: string            // e.g. "Valletta"
  country: string         // e.g. "Malta" (wikilink-stripped)
  hook: string            // first `>` blockquote line in the note body
  imageAvailable: boolean // true iff Attachments/<slug>-1.jpg exists
  slug: string            // e.g. "valletta-malta"
}

// ─── Default vault path — Pitfall 8: use homedir(), never a literal username ──

const DEFAULT_VAULT_PATH = join(homedir(), 'Documents', 'ObsidianVault')

// ─── Path-traversal guard (exported for unit testing and used by route) ───────

/**
 * Two-layer path-traversal guard for serving files from the vault Attachments dir.
 *
 * Layer 1: filename allowlist regex — only slug-based image filenames pass.
 *   Pattern: /^[a-z0-9-]+-\d+\.(jpg|jpeg|png|webp)$/i
 *   Blocks ../secrets.json, ../../etc/passwd, and any non-image filename BEFORE any fs access.
 *
 * Layer 2: resolve() + startsWith(attachmentsDir + sep) containment check.
 *   Even if the filename regex passes, the resolved absolute path must stay within
 *   the Attachments directory. Uses sep from node:path (not a hardcoded '/') for
 *   portability and boundary safety.
 *
 * Returns the absolute resolved path on success, or null if either guard fails.
 */
export function safeAttachmentPath(
  attachmentsDir: string,
  filename: string,
): string | null {
  // Layer 1: strict filename allowlist — only slug-based image filenames
  if (!/^[a-z0-9-]+-\d+\.(jpg|jpeg|png|webp)$/i.test(filename)) return null

  // Layer 2: path containment — resolved path must stay within attachmentsDir
  const resolved = resolve(join(attachmentsDir, filename))
  if (!resolved.startsWith(attachmentsDir + sep)) return null

  return resolved
}

// ─── Parsers — hand-rolled, zero dependency ───────────────────────────────────
//
// No gray-matter / js-yaml dependency (CLAUDE.md constraint, RESEARCH § No new packages).
// Pitfall 1: run-status.md is NOT YAML frontmatter — flat key:value, no --- delimiters.
// Pitfall 2: Daily Picks fallback — take FIRST match, non-greedy [[...]] stops at ]]

/**
 * Parse the flat key:value run-status.md file.
 * NOT the same as parseStateMd — run-status has no frontmatter delimiters.
 * Scan every line directly for 'destination: <City, Country>'.
 */
export function parseRunStatus(content: string): string | null {
  for (const line of content.split('\n')) {
    const m = line.match(/^destination:\s*(.+)$/)
    if (m) return m[1].trim()
  }
  return null
}

/**
 * Parse the top entry from Maps/Daily Picks.md.
 * Format: "- YYYY-MM-DD — [[City, Country]]" (newest-first).
 * Non-greedy .+? stops at ]] so trailing annotations like *(seed example)* are ignored.
 */
export function parseTopDailyPick(content: string): string | null {
  for (const line of content.split('\n')) {
    const m = line.match(/^-\s+\d{4}-\d{2}-\d{2}\s+[—-]\s+\[\[(.+?)\]\]/)
    if (m) return m[1].trim()
  }
  return null
}

/**
 * Parse a destination note's frontmatter + blockquote hook.
 * Uses the hand-rolled frontmatter parser pattern from notes.ts.
 * Pitfall 3: country is always a wikilink "[[Malta]]" — strip [[ ]] after quote-stripping.
 */
export function parseDestinationNote(content: string): {
  city: string | null
  country: string | null
  hook: string | null
} {
  const result: { city: string | null; country: string | null; hook: string | null } = {
    city: null,
    country: null,
    hook: null,
  }

  // Match the leading --- ... --- frontmatter block
  const fmMatch = content.match(/^---\n([\s\S]*?)\n---/)
  if (fmMatch) {
    const fm = fmMatch[1]
    // Line-scan flat key: value pairs; skip indented lines (nested YAML blocks)
    for (const line of fm.split('\n')) {
      if (line.startsWith(' ') || line.startsWith('\t')) continue
      const kv = line.match(/^([a-z_]+):\s*(.*)$/)
      if (!kv) continue
      const [, key, rawVal] = kv
      // Strip surrounding quotes, then trim
      const val = rawVal.replace(/^["']|["']$/g, '').trim()
      if (key === 'title' && val) {
        result.city = val
      }
      if (key === 'country' && val) {
        // Strip wikilink markers: "[[Malta]]" → "Malta"
        result.country = val.replace(/^\[\[|\]\]$/g, '').trim() || null
      }
    }
  }

  // H1 heading fallback: "# Valletta, Malta" → city=Valletta, country=Malta
  if (!result.city || !result.country) {
    const h1 = content.match(/^#\s+([^,\n]+),\s*(.+)$/m)
    if (h1) {
      if (!result.city) result.city = h1[1].trim()
      if (!result.country) result.country = h1[2].trim()
    }
  }

  // Hook: first '> text' blockquote line in the body (after frontmatter)
  const body = fmMatch ? content.slice(fmMatch[0].length) : content
  const hookMatch = body.match(/^>\s*(.+)$/m)
  if (hookMatch) result.hook = hookMatch[1].trim()

  return result
}

/**
 * Slugify a destination title for use as the image filename base.
 * Rule (verified against Attachments/ directory):
 *   1. Lowercase
 *   2. Remove all commas
 *   3. Replace one-or-more spaces with a single hyphen
 *   4. Collapse multiple hyphens (Pitfall 4)
 *
 * Examples:
 *   "Valletta, Malta"        → "valletta-malta"
 *   "Cape Town, South Africa" → "cape-town-south-africa"
 */
export function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/,/g, '')         // remove commas
    .replace(/\s+/g, '-')     // spaces → hyphens
    .replace(/-+/g, '-')      // collapse multiple hyphens (Pitfall 4)
    .trim()
}

// ─── Internal read helpers (per-file degrade pattern from notes.ts) ───────────

function readRunStatus(vaultPath: string): string | null {
  const filePath = join(vaultPath, '_meta', 'run-status.md')
  if (!existsSync(filePath)) return null
  try {
    const content = readFileSync(filePath, 'utf-8')
    return parseRunStatus(content)
  } catch {
    // Unreadable — degrade (D-10)
    return null
  }
}

function readTopDailyPick(vaultPath: string): string | null {
  const filePath = join(vaultPath, 'Maps', 'Daily Picks.md')
  if (!existsSync(filePath)) return null
  try {
    const content = readFileSync(filePath, 'utf-8')
    return parseTopDailyPick(content)
  } catch {
    // Unreadable — degrade (D-10)
    return null
  }
}

// ─── Provider class ───────────────────────────────────────────────────────────

export class DestinationProvider implements PanelProvider<DestinationData | null> {
  readonly id = 'destination'
  lastFetchedAt: Date | null = null

  async fetch(): Promise<DestinationData | null> {
    const config = loadConfig()
    const vaultPath = config.vaultPath ?? DEFAULT_VAULT_PATH

    // Step 1: Resolve today's pick name from run-status or Daily Picks fallback
    const pickName = readRunStatus(vaultPath) ?? readTopDailyPick(vaultPath)
    if (!pickName) {
      this.lastFetchedAt = new Date()
      return null  // → empty state
    }

    // Step 2: Read the destination note
    // Path-traversal safety: the pickName comes from trusted vault files
    // (run-status or Daily Picks), not from HTTP request input.
    const notePath = join(vaultPath, 'Destinations', `${pickName}.md`)
    if (!existsSync(notePath)) {
      this.lastFetchedAt = new Date()
      return null  // → empty state (note not yet written)
    }

    let content: string
    try {
      content = readFileSync(notePath, 'utf-8')
    } catch {
      // Unreadable — degrade (D-10)
      this.lastFetchedAt = new Date()
      return null
    }

    // Step 3: Parse the note
    const { city, country, hook } = parseDestinationNote(content)
    if (!city || !hook) {
      // Unparseable / incomplete note — degrade
      this.lastFetchedAt = new Date()
      return null
    }

    // Step 4: Derive slug and probe image availability
    const slug = slugify(pickName)
    const imagePath = join(vaultPath, 'Attachments', `${slug}-1.jpg`)
    const imageAvailable = existsSync(imagePath)

    this.lastFetchedAt = new Date()
    return {
      city,
      country: country ?? '',
      hook,
      imageAvailable,
      slug,
    }
  }

  // D-12: no cache — filesystem reads are cheap, always fetch fresh
  async getOrFetch(_maxAgeMs: number): Promise<DestinationData | null> {
    return this.fetch()
  }
}

// A4: Singleton export — never re-instantiate per request
export const destinationProvider = new DestinationProvider()
