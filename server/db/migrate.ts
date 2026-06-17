/**
 * runMigrations — applies all pending Drizzle migrations at server startup.
 *
 * Called inside server/index.ts startup try/catch before serve(), following the
 * crash-early pattern already present (Pitfall 7: DB must be initialized before routes).
 *
 * Uses import.meta.url to resolve the migrations folder relative to this file —
 * works correctly whether the server runs via tsx (development) or compiled JS (production).
 */
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { db } from './client.js'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const migrationsFolder = join(fileURLToPath(import.meta.url), '..', 'migrations')

export function runMigrations(): void {
  migrate(db, { migrationsFolder })
}
