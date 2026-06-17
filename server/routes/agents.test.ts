import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { PanelResponse } from '../providers/types.js'
import type { AgentsData } from '../providers/agents.js'

/**
 * Agents route tests — HTTP layer for /api/agents.
 *
 * Mirrors uptime.test.ts harness:
 *   - mkdtempSync + DAILYDASH_JOBS_DIR for isolated jobs dir
 *   - vi.resetModules() in beforeEach/afterEach for clean module state
 *   - Dynamic import (await import('../app.js')) AFTER env is set
 *
 * No external API mock needed — agents route reads filesystem (no network calls).
 */

type AgentsBody = PanelResponse<AgentsData>

/** Write a valid job state.json fixture */
function writeJobState(jobsDir: string, id: string, state: object): void {
  const jobDir = join(jobsDir, id)
  mkdirSync(jobDir, { recursive: true })
  writeFileSync(join(jobDir, 'state.json'), JSON.stringify(state), 'utf-8')
}

let tempJobsDir: string

beforeEach(() => {
  tempJobsDir = mkdtempSync(join(tmpdir(), 'dailydash-agents-route-test-'))
  process.env.DAILYDASH_JOBS_DIR = tempJobsDir
  // Clear module cache so agentsProvider re-resolves JOBS_DIR on each test
  vi.resetModules()
})

afterEach(() => {
  vi.unstubAllGlobals()
  delete process.env.DAILYDASH_JOBS_DIR
  rmSync(tempJobsDir, { recursive: true, force: true })
  vi.resetModules()
})

// ─── Envelope shape ───────────────────────────────────────────────────────────

describe('GET /api/agents — PanelResponse envelope', () => {
  it('returns a body with exactly data, lastFetchedAt, error keys', async () => {
    writeJobState(tempJobsDir, 'job-abc123', {
      state: 'running',
      name: 'test-job',
      intent: 'Test task',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })

    const { app } = await import('../app.js')
    const res = await app.fetch(new Request('http://localhost/api/agents'))

    expect(res.status).toBe(200)
    const body = await res.json() as AgentsBody
    expect(body).toHaveProperty('data')
    expect(body).toHaveProperty('lastFetchedAt')
    expect(body).toHaveProperty('error')
    // Exact top-level key count: no extra fields
    expect(Object.keys(body)).toHaveLength(3)
  })

  it('data.jobs is an array and data.configured is true on happy path', async () => {
    writeJobState(tempJobsDir, 'job-def456', {
      state: 'done',
      name: 'completed-job',
      intent: 'Completed task',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })

    const { app } = await import('../app.js')
    const res = await app.fetch(new Request('http://localhost/api/agents'))

    expect(res.status).toBe(200)
    const body = await res.json() as AgentsBody
    expect(body.error).toBeNull()
    expect(body.data).not.toBeNull()
    expect(Array.isArray(body.data?.jobs)).toBe(true)
    expect(body.data?.configured).toBe(true)
  })

  it('returns empty jobs array for empty jobs directory', async () => {
    // No job subdirectories written — just the pins.json might exist or not

    const { app } = await import('../app.js')
    const res = await app.fetch(new Request('http://localhost/api/agents'))

    expect(res.status).toBe(200)
    const body = await res.json() as AgentsBody
    expect(body.error).toBeNull()
    expect(body.data).not.toBeNull()
    expect(body.data?.jobs).toHaveLength(0)
    expect(body.data?.configured).toBe(true)
  })

  it('error is non-null and data is null when provider throws', async () => {
    // Remove the jobs dir entirely to force an error path (JOBS_DIR doesn't exist)
    // The agentsProvider returns { jobs: [], configured: true } for missing dir —
    // so we need to make getOrFetch itself throw by mocking the provider.
    // We achieve this by pointing DAILYDASH_JOBS_DIR to a non-directory file.
    rmSync(tempJobsDir, { recursive: true, force: true })

    // Create a FILE where the dir should be (so readdirSync throws ENOTDIR)
    writeFileSync(tempJobsDir, 'not-a-directory')

    const { app } = await import('../app.js')
    const res = await app.fetch(new Request('http://localhost/api/agents'))

    expect(res.status).toBe(200)
    const body = await res.json() as AgentsBody
    expect(body.data).toBeNull()
    expect(typeof body.error).toBe('string')
    expect((body.error ?? '').length).toBeGreaterThan(0)
  })
})

// ─── No lastOpenedAt handling ─────────────────────────────────────────────────

describe('GET /api/agents — no lastOpenedAt query param (D-12)', () => {
  it('route does not read or echo a lastOpenedAt param', async () => {
    writeJobState(tempJobsDir, 'job-ghi789', {
      state: 'running',
      name: 'active-job',
      intent: 'Active task',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })

    const { app } = await import('../app.js')
    // Pass a lastOpenedAt param — route should ignore it entirely
    const res = await app.fetch(
      new Request('http://localhost/api/agents?lastOpenedAt=2026-01-01T00:00:00.000Z'),
    )

    expect(res.status).toBe(200)
    const body = await res.json() as AgentsBody
    // data.jobs should not have a lastOpenedAt field (it's AgentsData, not UptimeData)
    expect(body.data).not.toHaveProperty('lastOpenedAt')
    expect(body.error).toBeNull()
  })
})

// ─── Job data integrity ───────────────────────────────────────────────────────

describe('GET /api/agents — job data', () => {
  it('returns job with correct id and state', async () => {
    writeJobState(tempJobsDir, 'job-test-01', {
      state: 'blocked',
      name: 'blocked-job',
      intent: 'Blocked task',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })

    const { app } = await import('../app.js')
    const res = await app.fetch(new Request('http://localhost/api/agents'))

    const body = await res.json() as AgentsBody
    const job = body.data?.jobs.find((j) => j.id === 'job-test-01')
    expect(job).toBeDefined()
    expect(job?.state).toBe('blocked')
    expect(job?.name).toBe('blocked-job')
  })
})
