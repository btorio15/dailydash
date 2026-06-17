/**
 * Drizzle + better-sqlite3 DB singleton.
 *
 * DB path: ~/.config/dailydash/state.db (first persistent store in this project).
 * Honors the DAILYDASH_CONFIG_DIR env override so tests can redirect to a temp dir,
 * exactly as server/config/loader.ts does for config.json and secrets.json.
 *
 * Security note: the DB file lives outside the repo tree (per STATE blockers).
 * Never store the refresh_token here — that belongs in the macOS Keychain.
 */
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { mkdirSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import * as schema from './schema.js'

function getConfigDir(): string {
  return process.env.DAILYDASH_CONFIG_DIR ?? join(homedir(), '.config', 'dailydash')
}

function ensureDbDir(): void {
  const dir = getConfigDir()
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
}

function createDb() {
  ensureDbDir()
  const dbPath = join(getConfigDir(), 'state.db')
  const sqlite = new Database(dbPath)
  return drizzle(sqlite, { schema })
}

export const db = createDb()
