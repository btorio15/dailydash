import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Loader tests run in an isolated temp dir via DAILYDASH_CONFIG_DIR env override.
 * They never touch ~/.config/dailydash.
 */

let tempDir: string

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempDir
})

afterEach(() => {
  delete process.env.DAILYDASH_CONFIG_DIR
  rmSync(tempDir, { recursive: true, force: true })
})

describe('loadConfig', () => {
  it('parses a valid config.json into AppConfig with defaults applied', async () => {
    const { loadConfig } = await import('../config/loader.js')
    writeFileSync(
      join(tempDir, 'config.json'),
      JSON.stringify({
        quickLinks: [{ label: 'GitHub', url: 'https://github.com' }],
        calendarIds: ['primary'],
      }),
    )
    const config = loadConfig()
    expect(config.quickLinks).toEqual([{ label: 'GitHub', url: 'https://github.com' }])
    expect(config.calendarIds).toEqual(['primary'])
    // Defaults applied to unset fields
    expect(Array.isArray(config.projectDirs)).toBe(true)
    expect(Array.isArray(config.agentEndpoints)).toBe(true)
  })

  it('throws a Zod error when a field has the wrong type', async () => {
    const { loadConfig } = await import('../config/loader.js')
    writeFileSync(
      join(tempDir, 'config.json'),
      JSON.stringify({ quickLinks: 'not-an-array' }),
    )
    expect(() => loadConfig()).toThrow()
  })

  it('creates config.json with defaults if the file is absent', async () => {
    const { loadConfig } = await import('../config/loader.js')
    const config = loadConfig()
    expect(Array.isArray(config.quickLinks)).toBe(true)
    expect(existsSync(join(tempDir, 'config.json'))).toBe(true)
  })
})

describe('loadSecrets', () => {
  it('parses a valid secrets.json', async () => {
    const { loadSecrets } = await import('../config/loader.js')
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({ uptimeRobotApiKey: 'ur-abc123' }),
    )
    const secrets = loadSecrets()
    expect(secrets.uptimeRobotApiKey).toBe('ur-abc123')
  })

  it('parses an empty secrets.json ({}) cleanly — all fields optional', async () => {
    const { loadSecrets } = await import('../config/loader.js')
    writeFileSync(join(tempDir, 'secrets.json'), JSON.stringify({}))
    const secrets = loadSecrets()
    expect(secrets.uptimeRobotApiKey).toBeUndefined()
    expect(secrets.anthropicApiKey).toBeUndefined()
    expect(secrets.googleRefreshToken).toBeUndefined()
  })

  it('creates secrets.json with empty defaults if the file is absent', async () => {
    const { loadSecrets } = await import('../config/loader.js')
    const secrets = loadSecrets()
    expect(secrets).toEqual({})
    expect(existsSync(join(tempDir, 'secrets.json'))).toBe(true)
  })
})

describe('CONFIG_PATH', () => {
  it('exports config, secrets, and state absolute paths', async () => {
    const { CONFIG_PATH } = await import('../config/loader.js')
    expect(CONFIG_PATH).toHaveProperty('config')
    expect(CONFIG_PATH).toHaveProperty('secrets')
    expect(CONFIG_PATH).toHaveProperty('state')
    // Paths must be absolute
    expect(CONFIG_PATH.config.startsWith('/')).toBe(true)
    expect(CONFIG_PATH.secrets.startsWith('/')).toBe(true)
    expect(CONFIG_PATH.state.startsWith('/')).toBe(true)
  })
})
