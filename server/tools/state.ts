import { readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import writeFileAtomic from 'write-file-atomic'
import { z } from 'zod'

/**
 * Per-project hash state for the todo-sync tool.
 *
 * Maps each absolute projectDir → the sha256 hex digest of its combined planning
 * inputs at the time of the last *successful* TODO.md write. The sync script reads
 * this to decide whether a project's inputs changed since last run; if the hash
 * matches, Claude is NOT called (the cost / WatchPaths-storm guard, T-qws-02).
 *
 * Stored at <configDir>/todo-sync-state.json. We mirror loader.ts's getConfigDir
 * (DAILYDASH_CONFIG_DIR override → ~/.config/dailydash) rather than importing the
 * private function, so the test env override is honored here too.
 */

function getConfigDir(): string {
  return process.env.DAILYDASH_CONFIG_DIR ?? join(homedir(), '.config', 'dailydash')
}

function getStatePath(): string {
  return join(getConfigDir(), 'todo-sync-state.json')
}

/** State shape: { "<absolute projectDir>": "<sha256 hex>" }. */
const SyncStateSchema = z.record(z.string(), z.string())

export type SyncState = z.infer<typeof SyncStateSchema>

/**
 * Read the per-project hash state. Degrades to {} on any failure (missing file,
 * invalid JSON, schema mismatch) — never throws, matching loader.ts readJsonFile.
 */
export function loadSyncState(): SyncState {
  const path = getStatePath()
  if (!existsSync(path)) return {}
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, 'utf-8'))
    const result = SyncStateSchema.safeParse(parsed)
    return result.success ? result.data : {}
  } catch {
    return {}
  }
}

/**
 * Persist the per-project hash state atomically.
 */
export function saveSyncState(state: SyncState): void {
  const path = getStatePath()
  writeFileAtomic.sync(path, JSON.stringify(state, null, 2))
}

/**
 * sha256 hex digest of the combined planning inputs. Used as the change-detection
 * key for the hash-gate (T-qws-02).
 */
export function hashInputs(combined: string): string {
  return createHash('sha256').update(combined, 'utf-8').digest('hex')
}
