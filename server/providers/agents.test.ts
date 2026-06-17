import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * AgentsProvider tests — unit tests for AG-01, AG-02, AG-03.
 *
 * Uses the temp-dir + env-override harness from uptime.test.ts:
 *   - mkdtempSync + DAILYDASH_JOBS_DIR for isolated jobs dir
 *   - vi.resetModules() in beforeEach/afterEach for clean module state
 *   - Dynamic import (await import('./agents.js')) AFTER env is set
 *
 * Key fixture helper: writeJobState(jobsDir, id, stateObj) creates
 * <jobsDir>/<id>/state.json mirroring the real ~/.claude/jobs/<id>/state.json shape.
 */

// ─── Fixture helpers ──────────────────────────────────────────────────────────

/** Write a valid job state.json fixture */
function writeJobState(jobsDir: string, id: string, state: object): void {
  const jobDir = join(jobsDir, id)
  mkdirSync(jobDir, { recursive: true })
  writeFileSync(join(jobDir, 'state.json'), JSON.stringify(state), 'utf-8')
}

/** Write malformed JSON to state.json */
function writeMalformedJobState(jobsDir: string, id: string): void {
  const jobDir = join(jobsDir, id)
  mkdirSync(jobDir, { recursive: true })
  writeFileSync(join(jobDir, 'state.json'), 'NOT_JSON', 'utf-8')
}

/** Create a job directory with NO state.json (mimics the live feb954c3/ case) */
function writeMissingStateJob(jobsDir: string, id: string): void {
  mkdirSync(join(jobsDir, id), { recursive: true })
  // No state.json written — this is the real case from feb954c3/
}

/** Write pins.json to the jobs dir */
function writePins(jobsDir: string, ids: string[]): void {
  writeFileSync(join(jobsDir, 'pins.json'), JSON.stringify(ids), 'utf-8')
}

/** ISO timestamp that is `hoursAgo` hours before now */
function isoHoursAgo(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * 60 * 60 * 1000).toISOString()
}

// ─── Test harness ─────────────────────────────────────────────────────────────

let tempJobsDir: string

beforeEach(() => {
  tempJobsDir = mkdtempSync(join(tmpdir(), 'dailydash-agents-test-'))
  process.env.DAILYDASH_JOBS_DIR = tempJobsDir
  vi.resetModules()
})

afterEach(() => {
  delete process.env.DAILYDASH_JOBS_DIR
  rmSync(tempJobsDir, { recursive: true, force: true })
  vi.resetModules()
})

// ─── AG-01: Status mapping ─────────────────────────────────────────────────────

describe('AG-01 — status mapping', () => {
  it('maps each known state.json state value to the correct DisplayState', async () => {
    const stateValues = ['running', 'blocked', 'done', 'stopped', 'failed'] as const
    for (const stateValue of stateValues) {
      const id = `job-${stateValue}`
      writeJobState(tempJobsDir, id, {
        state: stateValue,
        name: `Test Job ${stateValue}`,
        intent: `/cmd-${stateValue}`,
        createdAt: isoHoursAgo(2),
        updatedAt: isoHoursAgo(1),
      })
    }

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    expect(data.configured).toBe(true)
    const byId = Object.fromEntries(data.jobs.map((j) => [j.id, j]))

    for (const stateValue of stateValues) {
      const id = `job-${stateValue}`
      expect(byId[id].state).toBe(stateValue)
    }
  })

  it('maps unknown state string to "unreadable"', async () => {
    writeJobState(tempJobsDir, 'job-unknown', {
      state: 'some-future-state',
      name: 'Unknown State Job',
      intent: '/test',
      createdAt: isoHoursAgo(2),
      updatedAt: isoHoursAgo(1),
    })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    expect(data.jobs[0].state).toBe('unreadable')
  })

  it('populates name, intent, createdAt, updatedAt from state.json', async () => {
    const created = isoHoursAgo(3)
    const updated = isoHoursAgo(1)
    writeJobState(tempJobsDir, 'job-mapping', {
      state: 'done',
      name: 'My Project',
      intent: '/gsd-execute-phase',
      createdAt: created,
      updatedAt: updated,
    })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    expect(data.jobs).toHaveLength(1)
    const job = data.jobs[0]
    expect(job.id).toBe('job-mapping')
    expect(job.name).toBe('My Project')
    expect(job.intent).toBe('/gsd-execute-phase')
    expect(job.createdAt).toBe(created)
    expect(job.updatedAt).toBe(updated)
    expect(job.pinned).toBe(false)
  })

  it('name: null (Python None → JSON null) does not crash; name falls through to null', async () => {
    writeJobState(tempJobsDir, 'job-null-name', {
      state: 'done',
      name: null, // Python None → JSON null
      intent: '/some-command',
      createdAt: isoHoursAgo(2),
      updatedAt: isoHoursAgo(1),
    })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    expect(data.jobs).toHaveLength(1)
    expect(data.jobs[0].name).toBeNull()
  })
})

// ─── AG-01: Absent jobs directory ─────────────────────────────────────────────

describe('AG-01 — absent jobs dir', () => {
  it('returns { jobs: [], configured: true } when jobs dir does not exist — no throw', async () => {
    // Remove the temp dir so it doesn't exist
    rmSync(tempJobsDir, { recursive: true, force: true })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    expect(data.jobs).toEqual([])
    expect(data.configured).toBe(true)
  })
})

// ─── AG-01: Sort order ─────────────────────────────────────────────────────────

describe('AG-01 — sort order', () => {
  it('sorts non-pinned jobs: running → blocked → failed → done → stopped', async () => {
    // All jobs updated at same time to test group ordering
    const updatedAt = isoHoursAgo(1)
    const createdAt = isoHoursAgo(2)

    writeJobState(tempJobsDir, 'job-stopped', { state: 'stopped', name: 'S', intent: '/s', createdAt, updatedAt })
    writeJobState(tempJobsDir, 'job-done', { state: 'done', name: 'D', intent: '/d', createdAt, updatedAt })
    writeJobState(tempJobsDir, 'job-failed', { state: 'failed', name: 'F', intent: '/f', createdAt, updatedAt })
    writeJobState(tempJobsDir, 'job-blocked', { state: 'blocked', name: 'B', intent: '/b', createdAt, updatedAt })
    writeJobState(tempJobsDir, 'job-running', { state: 'running', name: 'R', intent: '/r', createdAt, updatedAt })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    // All are within 24h so all should be returned
    // Expected order by group rank: running(0), blocked(1), failed(2), done(3), stopped(4)
    const states = data.jobs.map((j) => j.state)
    expect(states).toEqual(['running', 'blocked', 'failed', 'done', 'stopped'])
  })

  it('within the same group, sorts by updatedAt descending (most recent first)', async () => {
    const createdAt = isoHoursAgo(5)

    writeJobState(tempJobsDir, 'running-older', {
      state: 'running', name: 'Older', intent: '/old', createdAt,
      updatedAt: isoHoursAgo(3), // older
    })
    writeJobState(tempJobsDir, 'running-newer', {
      state: 'running', name: 'Newer', intent: '/new', createdAt,
      updatedAt: isoHoursAgo(1), // more recent
    })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    expect(data.jobs[0].id).toBe('running-newer')
    expect(data.jobs[1].id).toBe('running-older')
  })
})

// ─── AG-01: 24h recency filter ────────────────────────────────────────────────

describe('AG-01 — 24h recency filter', () => {
  it('hides done job with updatedAt older than 24h', async () => {
    writeJobState(tempJobsDir, 'job-old-done', {
      state: 'done',
      name: 'Old Done Job',
      intent: '/old',
      createdAt: isoHoursAgo(30),
      updatedAt: isoHoursAgo(25), // older than 24h
    })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    expect(data.jobs).toHaveLength(0)
  })

  it('hides stopped job with updatedAt older than 24h', async () => {
    writeJobState(tempJobsDir, 'job-old-stopped', {
      state: 'stopped',
      name: 'Old Stopped Job',
      intent: '/old',
      createdAt: isoHoursAgo(30),
      updatedAt: isoHoursAgo(25), // older than 24h
    })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    expect(data.jobs).toHaveLength(0)
  })

  it('keeps done job with updatedAt within 24h', async () => {
    writeJobState(tempJobsDir, 'job-recent-done', {
      state: 'done',
      name: 'Recent Done Job',
      intent: '/recent',
      createdAt: isoHoursAgo(5),
      updatedAt: isoHoursAgo(1), // within 24h
    })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    expect(data.jobs).toHaveLength(1)
    expect(data.jobs[0].id).toBe('job-recent-done')
  })

  it('always shows running job regardless of updatedAt age', async () => {
    writeJobState(tempJobsDir, 'job-old-running', {
      state: 'running',
      name: 'Old Running Job',
      intent: '/long-running',
      createdAt: isoHoursAgo(48),
      updatedAt: isoHoursAgo(25), // older than 24h, but running — always shown
    })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    expect(data.jobs).toHaveLength(1)
    expect(data.jobs[0].id).toBe('job-old-running')
  })

  it('always shows blocked job regardless of updatedAt age', async () => {
    writeJobState(tempJobsDir, 'job-old-blocked', {
      state: 'blocked',
      name: 'Old Blocked Job',
      intent: '/blocked',
      createdAt: isoHoursAgo(48),
      updatedAt: isoHoursAgo(25), // older than 24h, but blocked — always shown
    })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    expect(data.jobs).toHaveLength(1)
    expect(data.jobs[0].id).toBe('job-old-blocked')
  })

  it('always shows failed job regardless of updatedAt age', async () => {
    writeJobState(tempJobsDir, 'job-old-failed', {
      state: 'failed',
      name: 'Old Failed Job',
      intent: '/failed',
      createdAt: isoHoursAgo(48),
      updatedAt: isoHoursAgo(25), // older than 24h, but failed — always shown
    })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    expect(data.jobs).toHaveLength(1)
    expect(data.jobs[0].id).toBe('job-old-failed')
  })

  it('drops done job with null updatedAt (no update time → cannot determine recency → drop)', async () => {
    writeJobState(tempJobsDir, 'job-null-updated', {
      state: 'done',
      name: 'No UpdatedAt Job',
      intent: '/test',
      createdAt: isoHoursAgo(5),
      // No updatedAt field — terminal state with no update time → hidden
    })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    // Terminal job with null updatedAt should be dropped
    expect(data.jobs).toHaveLength(0)
  })
})

// ─── AG-02: Pinned jobs ────────────────────────────────────────────────────────

describe('AG-02 — pinned jobs appear first regardless of state/age', () => {
  it('pinned job appears first even when done and older than 24h (Pitfall 8)', async () => {
    // A running job (should normally appear first)
    writeJobState(tempJobsDir, 'job-running', {
      state: 'running',
      name: 'Running Job',
      intent: '/run',
      createdAt: isoHoursAgo(2),
      updatedAt: isoHoursAgo(1),
    })
    // A done job that is 3 days old — would normally be hidden by recency filter
    // But it is pinned so it must appear first
    writeJobState(tempJobsDir, 'job-pinned-done-old', {
      state: 'done',
      name: 'Pinned Old Done',
      intent: '/pinned',
      createdAt: isoHoursAgo(72),
      updatedAt: isoHoursAgo(72), // 3 days old
    })
    writePins(tempJobsDir, ['job-pinned-done-old'])

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    // Pinned done-3d-old job must appear first
    expect(data.jobs[0].id).toBe('job-pinned-done-old')
    expect(data.jobs[0].pinned).toBe(true)
    // Running job follows
    expect(data.jobs[1].id).toBe('job-running')
  })

  it('preserves pins.json order for multiple pinned jobs', async () => {
    writeJobState(tempJobsDir, 'job-pin-A', { state: 'done', name: 'Pin A', intent: '/a', createdAt: isoHoursAgo(2), updatedAt: isoHoursAgo(1) })
    writeJobState(tempJobsDir, 'job-pin-B', { state: 'done', name: 'Pin B', intent: '/b', createdAt: isoHoursAgo(2), updatedAt: isoHoursAgo(1) })
    writeJobState(tempJobsDir, 'job-pin-C', { state: 'done', name: 'Pin C', intent: '/c', createdAt: isoHoursAgo(2), updatedAt: isoHoursAgo(1) })
    // Pin order: B first, then A, then C
    writePins(tempJobsDir, ['job-pin-B', 'job-pin-A', 'job-pin-C'])

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    expect(data.jobs[0].id).toBe('job-pin-B')
    expect(data.jobs[1].id).toBe('job-pin-A')
    expect(data.jobs[2].id).toBe('job-pin-C')
  })

  it('pinned: false for non-pinned jobs', async () => {
    writeJobState(tempJobsDir, 'job-regular', { state: 'running', name: 'Regular', intent: '/r', createdAt: isoHoursAgo(1), updatedAt: isoHoursAgo(1) })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    expect(data.jobs[0].pinned).toBe(false)
  })
})

// ─── AG-02: Running jobs include createdAt ────────────────────────────────────

describe('AG-02 — running jobs include createdAt for elapsed computation', () => {
  it('running job has non-null createdAt', async () => {
    const created = isoHoursAgo(2)
    writeJobState(tempJobsDir, 'job-running', {
      state: 'running',
      name: 'Active Job',
      intent: '/run',
      createdAt: created,
      updatedAt: isoHoursAgo(1),
    })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    expect(data.jobs).toHaveLength(1)
    expect(data.jobs[0].state).toBe('running')
    expect(data.jobs[0].createdAt).toBe(created)
    expect(data.jobs[0].createdAt).not.toBeNull()
  })
})

// ─── AG-03: Malformed state.json ──────────────────────────────────────────────

describe('AG-03 — malformed state.json', () => {
  it('malformed JSON ("NOT_JSON") → unreadable record; scan does not throw', async () => {
    writeMalformedJobState(tempJobsDir, 'job-bad-json')
    // Valid sibling job
    writeJobState(tempJobsDir, 'job-valid', {
      state: 'done',
      name: 'Valid Job',
      intent: '/valid',
      createdAt: isoHoursAgo(2),
      updatedAt: isoHoursAgo(1),
    })

    const { agentsProvider } = await import('./agents.js')

    // Must not throw
    await expect(agentsProvider.fetch()).resolves.toBeDefined()

    const data = await agentsProvider.fetch()
    const byId = Object.fromEntries(data.jobs.map((j) => [j.id, j]))

    // Malformed job → unreadable
    expect(byId['job-bad-json'].state).toBe('unreadable')
    // Valid sibling still returned
    expect(byId['job-valid'].state).toBe('done')
  })
})

// ─── AG-03: Missing state.json ────────────────────────────────────────────────

describe('AG-03 — missing state.json (feb954c3 case)', () => {
  it('directory exists but no state.json → unreadable record; sibling valid jobs returned', async () => {
    writeMissingStateJob(tempJobsDir, 'feb954c3')
    writeJobState(tempJobsDir, 'job-valid', {
      state: 'running',
      name: 'Valid Running',
      intent: '/run',
      createdAt: isoHoursAgo(1),
      updatedAt: isoHoursAgo(1),
    })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    const byId = Object.fromEntries(data.jobs.map((j) => [j.id, j]))

    // Missing state.json → unreadable
    expect(byId['feb954c3'].state).toBe('unreadable')
    expect(byId['feb954c3'].name).toBeNull()
    expect(byId['feb954c3'].intent).toBeNull()

    // Sibling job returned correctly
    expect(byId['job-valid'].state).toBe('running')
  })
})

// ─── AG-03: Zod validation failure ────────────────────────────────────────────

describe('AG-03 — Zod validation failure', () => {
  it('Zod-invalid shape (state is non-string) → unreadable record; scan does not throw', async () => {
    // state field is a number (invalid) — Zod z.string().optional() allows undefined
    // but z.string() on an actual number-type field will fail safeParse
    // Write a state.json where state is explicitly typed wrong via a coerced structure:
    // Since z.string().optional() accepts undefined but rejects numbers,
    // we need a schema-breaking shape. Use an object that has state as array:
    writeJobState(tempJobsDir, 'job-zod-invalid', {
      state: ['array-not-a-string'], // invalid: array instead of string
      name: 123,                     // invalid: number instead of string
      intent: true,                  // invalid: bool instead of string
      createdAt: 'not-a-datetime',   // invalid: z.string().datetime() will reject this
    })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    // Zod should reject this and produce unreadable
    const job = data.jobs.find((j) => j.id === 'job-zod-invalid')
    expect(job).toBeDefined()
    expect(job!.state).toBe('unreadable')
  })
})

// ─── AG-03: Empty jobs dir ────────────────────────────────────────────────────

describe('AG-03 — empty jobs dir', () => {
  it('empty jobs directory → empty jobs array, no throw', async () => {
    // tempJobsDir is empty (no job subdirs)
    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    expect(data.jobs).toEqual([])
    expect(data.configured).toBe(true)
  })
})

// ─── Pitfall 7: pins.json excluded from job list ──────────────────────────────

describe('Pitfall 7 — pins.json is NOT emitted as a job row', () => {
  it('pins.json file in jobs dir does not appear as a job entry', async () => {
    writePins(tempJobsDir, []) // creates pins.json in the jobs dir
    writeJobState(tempJobsDir, 'job-real', {
      state: 'done',
      name: 'Real Job',
      intent: '/real',
      createdAt: isoHoursAgo(2),
      updatedAt: isoHoursAgo(1),
    })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    const ids = data.jobs.map((j) => j.id)
    expect(ids).not.toContain('pins.json')
    expect(ids).toContain('job-real')
  })
})

// ─── pins.json resilience ─────────────────────────────────────────────────────

describe('AG-02 — pins.json resilience', () => {
  it('malformed pins.json does not crash; all jobs treated as non-pinned', async () => {
    // Write malformed pins.json
    writeFileSync(join(tempJobsDir, 'pins.json'), 'NOT_VALID_JSON', 'utf-8')
    writeJobState(tempJobsDir, 'job-a', { state: 'running', name: 'Job A', intent: '/a', createdAt: isoHoursAgo(1), updatedAt: isoHoursAgo(1) })

    const { agentsProvider } = await import('./agents.js')

    await expect(agentsProvider.fetch()).resolves.toBeDefined()
    const data = await agentsProvider.fetch()

    expect(data.jobs).toHaveLength(1)
    expect(data.jobs[0].pinned).toBe(false)
  })

  it('missing pins.json → no pins, no crash', async () => {
    // No pins.json written
    writeJobState(tempJobsDir, 'job-b', { state: 'running', name: 'Job B', intent: '/b', createdAt: isoHoursAgo(1), updatedAt: isoHoursAgo(1) })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    expect(data.jobs[0].pinned).toBe(false)
  })

  it('pins.json with non-string entries (only string IDs kept)', async () => {
    // pins.json with mixed types — non-strings should be filtered out
    writeFileSync(join(tempJobsDir, 'pins.json'), JSON.stringify([123, 'job-c', null, 'job-d']), 'utf-8')
    writeJobState(tempJobsDir, 'job-c', { state: 'done', name: 'C', intent: '/c', createdAt: isoHoursAgo(2), updatedAt: isoHoursAgo(1) })
    writeJobState(tempJobsDir, 'job-d', { state: 'done', name: 'D', intent: '/d', createdAt: isoHoursAgo(2), updatedAt: isoHoursAgo(1) })

    const { agentsProvider } = await import('./agents.js')
    const data = await agentsProvider.fetch()

    const byId = Object.fromEntries(data.jobs.map((j) => [j.id, j]))
    expect(byId['job-c'].pinned).toBe(true)
    expect(byId['job-d'].pinned).toBe(true)
    // Ensure job-c and job-d appear in pins order (first two positions)
    expect(data.jobs[0].id).toBe('job-c')
    expect(data.jobs[1].id).toBe('job-d')
  })
})

// ─── lastFetchedAt ────────────────────────────────────────────────────────────

describe('AgentsProvider.lastFetchedAt', () => {
  it('lastFetchedAt is null before first fetch', async () => {
    const { agentsProvider } = await import('./agents.js')
    expect(agentsProvider.lastFetchedAt).toBeNull()
  })

  it('lastFetchedAt is set after fetch()', async () => {
    const { agentsProvider } = await import('./agents.js')
    const before = Date.now()
    await agentsProvider.fetch()
    const after = Date.now()

    expect(agentsProvider.lastFetchedAt).not.toBeNull()
    expect(agentsProvider.lastFetchedAt!.getTime()).toBeGreaterThanOrEqual(before)
    expect(agentsProvider.lastFetchedAt!.getTime()).toBeLessThanOrEqual(after)
  })

  it('getOrFetch() calls fetch() unconditionally (no cache)', async () => {
    const { agentsProvider } = await import('./agents.js')
    // Should resolve without error (no cache logic to worry about)
    const result = await agentsProvider.getOrFetch(60_000)
    expect(result.configured).toBe(true)
  })
})
