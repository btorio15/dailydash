import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { PanelResponse } from '../providers/types.js'
import type { NotesData } from '../providers/notes.js'

/**
 * Notes route tests — HTTP layer for /api/notes.
 *
 * Mirrors agents.test.ts harness:
 *   - mkdtempSync + DAILYDASH_CONFIG_DIR for isolated config dir
 *   - vi.resetModules() in beforeEach/afterEach for clean module state
 *   - Dynamic import (await import('../app.js')) AFTER env is set
 *
 * No external API mock needed — notes route reads filesystem (no network calls).
 */

type NotesBody = PanelResponse<NotesData>

/** Write a minimal project fixture with optional STATE.md and TODO.md */
function writeFixtureProject(
  configDir: string,
  projectName: string,
  opts: {
    stateContent?: string
    todoContent?: string
  } = {},
): string {
  const projectDir = join(configDir, 'projects', projectName)
  mkdirSync(join(projectDir, '.planning'), { recursive: true })

  if (opts.stateContent !== undefined) {
    writeFileSync(join(projectDir, '.planning', 'STATE.md'), opts.stateContent, 'utf-8')
  }
  if (opts.todoContent !== undefined) {
    writeFileSync(join(projectDir, 'TODO.md'), opts.todoContent, 'utf-8')
  }

  return projectDir
}

const SAMPLE_STATE_MD = `---
status: executing
milestone_name: milestone
last_activity: 2026-06-17
progress:
  completed_phases: 2
---
`

const SAMPLE_TODO_MD = `# TODO

- [ ] Set up OAuth consent screen
- [ ] Test refresh token flow
- [ ] Add weather panel endpoint
- [x] Already done task (should be excluded)
`

let tempConfigDir: string

beforeEach(() => {
  tempConfigDir = mkdtempSync(join(tmpdir(), 'dailydash-notes-route-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempConfigDir
  // Clear module cache so notesProvider re-resolves config on each test
  vi.resetModules()
})

afterEach(() => {
  vi.unstubAllGlobals()
  delete process.env.DAILYDASH_CONFIG_DIR
  rmSync(tempConfigDir, { recursive: true, force: true })
  vi.resetModules()
})

// ─── Envelope shape ───────────────────────────────────────────────────────────

describe('GET /api/notes — PanelResponse envelope', () => {
  it('returns a body with exactly data, lastFetchedAt, error keys', async () => {
    const projectDir = writeFixtureProject(tempConfigDir, 'my-project', {
      stateContent: SAMPLE_STATE_MD,
      todoContent: SAMPLE_TODO_MD,
    })

    // Write config.json pointing at the project
    writeFileSync(
      join(tempConfigDir, 'config.json'),
      JSON.stringify({ projectDirs: [projectDir] }),
      'utf-8',
    )

    const { app } = await import('../app.js')
    const res = await app.fetch(new Request('http://localhost/api/notes'))

    expect(res.status).toBe(200)
    const body = (await res.json()) as NotesBody
    expect(body).toHaveProperty('data')
    expect(body).toHaveProperty('lastFetchedAt')
    expect(body).toHaveProperty('error')
    // Exact top-level key count: no extra fields
    expect(Object.keys(body)).toHaveLength(3)
  })

  it('data.projects is an array and error is null on happy path', async () => {
    const projectDir = writeFixtureProject(tempConfigDir, 'my-project', {
      stateContent: SAMPLE_STATE_MD,
      todoContent: SAMPLE_TODO_MD,
    })

    writeFileSync(
      join(tempConfigDir, 'config.json'),
      JSON.stringify({ projectDirs: [projectDir] }),
      'utf-8',
    )

    const { app } = await import('../app.js')
    const res = await app.fetch(new Request('http://localhost/api/notes'))

    expect(res.status).toBe(200)
    const body = (await res.json()) as NotesBody
    expect(body.error).toBeNull()
    expect(body.data).not.toBeNull()
    expect(Array.isArray(body.data?.projects)).toBe(true)
    expect(body.data?.projects.length).toBeGreaterThan(0)
  })

  it('returns empty projects array for empty projectDirs config', async () => {
    // Config with no project dirs
    writeFileSync(
      join(tempConfigDir, 'config.json'),
      JSON.stringify({ projectDirs: [] }),
      'utf-8',
    )

    const { app } = await import('../app.js')
    const res = await app.fetch(new Request('http://localhost/api/notes'))

    expect(res.status).toBe(200)
    const body = (await res.json()) as NotesBody
    expect(body.error).toBeNull()
    expect(body.data).not.toBeNull()
    expect(body.data?.projects).toHaveLength(0)
  })

  it('returns empty projects array when no config.json (loadConfig default)', async () => {
    // No config.json written — loadConfig returns { projectDirs: [] } by default

    const { app } = await import('../app.js')
    const res = await app.fetch(new Request('http://localhost/api/notes'))

    expect(res.status).toBe(200)
    const body = (await res.json()) as NotesBody
    expect(body.error).toBeNull()
    expect(body.data).not.toBeNull()
    expect(body.data?.projects).toHaveLength(0)
  })
})

// ─── No query params ──────────────────────────────────────────────────────────

describe('GET /api/notes — no query params (D-12)', () => {
  it('route ignores any query params passed', async () => {
    writeFileSync(
      join(tempConfigDir, 'config.json'),
      JSON.stringify({ projectDirs: [] }),
      'utf-8',
    )

    const { app } = await import('../app.js')
    // Pass a lastOpenedAt param — route should ignore it entirely
    const res = await app.fetch(
      new Request('http://localhost/api/notes?lastOpenedAt=2026-01-01T00:00:00.000Z'),
    )

    expect(res.status).toBe(200)
    const body = (await res.json()) as NotesBody
    expect(body.error).toBeNull()
  })
})

// ─── Project data integrity ───────────────────────────────────────────────────

describe('GET /api/notes — project data', () => {
  it('returns project with correct name, status, and todos on happy path', async () => {
    const projectDir = writeFixtureProject(tempConfigDir, 'dailydash', {
      stateContent: SAMPLE_STATE_MD,
      todoContent: SAMPLE_TODO_MD,
    })

    writeFileSync(
      join(tempConfigDir, 'config.json'),
      JSON.stringify({ projectDirs: [projectDir] }),
      'utf-8',
    )

    const { app } = await import('../app.js')
    const res = await app.fetch(new Request('http://localhost/api/notes'))

    const body = (await res.json()) as NotesBody
    const project = body.data?.projects[0]
    expect(project).toBeDefined()
    expect(project?.name).toBe('dailydash')
    expect(project?.status).toBe('executing')
    expect(project?.stateAvailable).toBe(true)
    expect(project?.todosAvailable).toBe(true)
    expect(project?.todos.length).toBeGreaterThan(0)
    // Only unchecked todos (3 unchecked in SAMPLE_TODO_MD, 1 checked is excluded)
    expect(project?.todos).not.toContain('Already done task (should be excluded)')
  })
})
