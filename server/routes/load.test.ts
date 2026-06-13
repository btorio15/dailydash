import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Load route tests run with DAILYDASH_CONFIG_DIR pointing at a temp dir
 * so they never touch ~/.config/dailydash.
 *
 * The CONFIG_PATH module is reset between tests via module re-import.
 */

let tempDir: string

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-load-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempDir
  // Clear module cache so CONFIG_PATH re-resolves on each test
  vi.resetModules()
})

afterEach(() => {
  delete process.env.DAILYDASH_CONFIG_DIR
  rmSync(tempDir, { recursive: true, force: true })
  vi.resetModules()
})

async function callLoadRoute(): Promise<{ lastOpenedAt: string | null }> {
  // Dynamically import the app after env is set so CONFIG_PATH resolves to tempDir
  const { app } = await import('../app.js')
  const req = new Request('http://localhost/api/load')
  const res = await app.fetch(req)
  return res.json() as Promise<{ lastOpenedAt: string | null }>
}

describe('GET /api/load — no prior state.json', () => {
  it('returns lastOpenedAt: null when no state exists', async () => {
    const body = await callLoadRoute()
    expect(body.lastOpenedAt).toBeNull()
  })

  it('creates state.json on disk after the first call', async () => {
    await callLoadRoute()
    const statePath = join(tempDir, 'state.json')
    expect(existsSync(statePath)).toBe(true)
    const state = JSON.parse(readFileSync(statePath, 'utf-8'))
    expect(typeof state.lastOpenedAt).toBe('string')
    // Verify it is a valid ISO 8601 date
    expect(() => new Date(state.lastOpenedAt)).not.toThrow()
    expect(new Date(state.lastOpenedAt).getTime()).toBeGreaterThan(0)
  })
})

describe('GET /api/load — prior state.json exists', () => {
  it('returns the PRIOR lastOpenedAt value (not the new one)', async () => {
    const priorTimestamp = '2026-01-01T08:00:00.000Z'
    const statePath = join(tempDir, 'state.json')

    // Write prior state
    const { writeFileSync } = await import('node:fs')
    writeFileSync(statePath, JSON.stringify({ lastOpenedAt: priorTimestamp }))

    const body = await callLoadRoute()
    expect(body.lastOpenedAt).toBe(priorTimestamp)
  })

  it('updates state.json on disk with a newer timestamp after the call', async () => {
    const priorTimestamp = '2026-01-01T08:00:00.000Z'
    const statePath = join(tempDir, 'state.json')

    const { writeFileSync } = await import('node:fs')
    writeFileSync(statePath, JSON.stringify({ lastOpenedAt: priorTimestamp }))

    const before = Date.now()
    await callLoadRoute()
    const after = Date.now()

    const state = JSON.parse(readFileSync(statePath, 'utf-8'))
    const writtenTime = new Date(state.lastOpenedAt).getTime()
    expect(writtenTime).toBeGreaterThanOrEqual(before)
    expect(writtenTime).toBeLessThanOrEqual(after + 1000)
  })

  it('restart-survival: the written lastOpenedAt is readable on the next call', async () => {
    // First call — sets initial state
    await callLoadRoute()
    vi.resetModules()

    // Second call — should return the value written by the first call
    process.env.DAILYDASH_CONFIG_DIR = tempDir
    const statePath = join(tempDir, 'state.json')
    const stateAfterFirst = JSON.parse(readFileSync(statePath, 'utf-8'))
    const firstWrittenAt = stateAfterFirst.lastOpenedAt

    const body = await callLoadRoute()
    expect(body.lastOpenedAt).toBe(firstWrittenAt)
  })
})

describe('GET /api/load — secret leakage guard', () => {
  it('response body contains no secret key names', async () => {
    // Write a secrets file with values to ensure they could leak
    const { writeFileSync } = await import('node:fs')
    writeFileSync(
      join(tempDir, 'secrets.json'),
      JSON.stringify({
        uptimeRobotApiKey: 'ur-secret-key',
        anthropicApiKey: 'sk-ant-secret',
        googleRefreshToken: 'ya29-refresh-secret',
      }),
    )

    const { app } = await import('../app.js')
    const req = new Request('http://localhost/api/load')
    const res = await app.fetch(req)
    const body = await res.json()

    // The response object must not contain these keys
    expect(body).not.toHaveProperty('uptimeRobotApiKey')
    expect(body).not.toHaveProperty('anthropicApiKey')
    expect(body).not.toHaveProperty('googleRefreshToken')

    // And the serialized body must not contain the secret values
    const serialized = JSON.stringify(body)
    expect(serialized).not.toContain('ur-secret-key')
    expect(serialized).not.toContain('sk-ant-secret')
    expect(serialized).not.toContain('ya29-refresh-secret')
  })
})

describe('GET /api/status', () => {
  it('returns {ok: true}', async () => {
    const { app } = await import('../app.js')
    const req = new Request('http://localhost/api/status')
    const res = await app.fetch(req)
    const body = await res.json()
    expect(body).toEqual({ ok: true })
  })
})
