/**
 * server/db tests — unit tests for DB-01: google_tokens schema, client singleton,
 * and startup migration.
 *
 * Isolation: DAILYDASH_CONFIG_DIR is set to a temp dir before each test so
 * the DB file never touches ~/.config/dailydash. vi.resetModules() ensures
 * the singleton in db/client.ts is re-created with the temp path.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let tempDir: string

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-db-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempDir
  vi.resetModules()
})

afterEach(() => {
  delete process.env.DAILYDASH_CONFIG_DIR
  try {
    rmSync(tempDir, { recursive: true, force: true })
  } catch {
    // best-effort cleanup
  }
})

describe('DB schema + client', () => {
  it('exports db singleton', async () => {
    const { db } = await import('./client.js')
    expect(db).toBeDefined()
  })

  it('exports googleTokens table with expected columns', async () => {
    const { googleTokens } = await import('./schema.js')
    expect(googleTokens).toBeDefined()
    // Verify the table has the expected column definitions
    const columnNames = Object.keys(googleTokens)
    expect(columnNames).toContain('id')
    expect(columnNames).toContain('accessToken')
    expect(columnNames).toContain('tokenExpiryTs')
  })
})

describe('runMigrations + insert/select round-trip', () => {
  it('creates google_tokens table after migration and round-trips an insert', async () => {
    const { runMigrations } = await import('./migrate.js')
    const { db } = await import('./client.js')
    const { googleTokens } = await import('./schema.js')

    // Migration creates the google_tokens table
    runMigrations()

    // Insert a row
    db.insert(googleTokens).values({ accessToken: 'test-access-token', tokenExpiryTs: 1234567890000 }).run()

    // Select and verify
    const rows = db.select().from(googleTokens).all()
    expect(rows).toHaveLength(1)
    expect(rows[0].accessToken).toBe('test-access-token')
    expect(rows[0].tokenExpiryTs).toBe(1234567890000)
  })

  it('table starts empty after migration', async () => {
    const { runMigrations } = await import('./migrate.js')
    const { db } = await import('./client.js')
    const { googleTokens } = await import('./schema.js')

    runMigrations()

    const rows = db.select().from(googleTokens).all()
    expect(rows).toHaveLength(0)
  })

  it('runMigrations is idempotent (calling twice does not error)', async () => {
    const { runMigrations } = await import('./migrate.js')

    expect(() => {
      runMigrations()
      runMigrations()
    }).not.toThrow()
  })
})
