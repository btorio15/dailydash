import { readFileSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  AppConfigSchema,
  SecretsConfigSchema,
  type AppConfig,
  type SecretsConfig,
} from './schemas.js'

/**
 * Config directory: resolved from HOME or overridden by DAILYDASH_CONFIG_DIR env.
 * The env override is for testing only — never accept a path from HTTP request input
 * (path-traversal mitigation, T-01-05).
 */
function getConfigDir(): string {
  return process.env.DAILYDASH_CONFIG_DIR ?? join(homedir(), '.config', 'dailydash')
}

export function ensureConfigDir(): void {
  const dir = getConfigDir()
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
}

function readJsonFile<T>(filePath: string, defaults: T): T {
  if (!existsSync(filePath)) {
    writeFileSync(filePath, JSON.stringify(defaults, null, 2), 'utf-8')
    return defaults
  }
  // WR-05: guard against hand-edited files with invalid JSON. A SyntaxError here
  // would propagate through the route's catch block as a confusing raw error message
  // during the first-run setup flow where the user edits secrets.json manually.
  // Return defaults on parse failure — the user will see the config state (no-key)
  // rather than a cryptic error.
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(filePath, 'utf-8'))
  } catch {
    return defaults
  }
  return parsed as T
}

export function loadConfig(): AppConfig {
  ensureConfigDir()
  const configPath = join(getConfigDir(), 'config.json')
  const raw = readJsonFile(configPath, {})
  return AppConfigSchema.parse(raw)
}

export function loadSecrets(): SecretsConfig {
  ensureConfigDir()
  const secretsPath = join(getConfigDir(), 'secrets.json')
  const raw = readJsonFile(secretsPath, {})
  return SecretsConfigSchema.parse(raw)
}

/**
 * Absolute paths to each config file.
 * Exported as a lazy getter so tests that set DAILYDASH_CONFIG_DIR
 * before importing this module get the correct paths.
 */
export const CONFIG_PATH = {
  get config() {
    return join(getConfigDir(), 'config.json')
  },
  get secrets() {
    return join(getConfigDir(), 'secrets.json')
  },
  get state() {
    return join(getConfigDir(), 'state.json')
  },
}
