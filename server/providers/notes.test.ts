import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * NotesProvider tests — unit tests for NT-01, NT-02.
 *
 * Uses the temp-dir + env-override harness from uptime.test.ts:
 *   - mkdtempSync + DAILYDASH_CONFIG_DIR for isolated config
 *   - vi.resetModules() in beforeEach/afterEach for clean module state
 *   - Dynamic import (await import('./notes.js')) AFTER env is set
 *   - writeFixtureProject helper for creating test project directories
 */

// ─── Fixture helpers ──────────────────────────────────────────────────────────

function writeFixtureProject(
  baseDir: string,
  projectName: string,
  opts: {
    stateContent?: string
    todoContent?: string          // written to <projectDir>/TODO.md
    todoPlanningContent?: string  // written to <projectDir>/.planning/TODO.md
    // GSD pending captures: filename → file content, written to
    // <projectDir>/.planning/todos/pending/<filename> (quick-260617-38l)
    pendingCaptures?: Record<string, string>
  } = {},
): string {
  const projectDir = join(baseDir, projectName)
  mkdirSync(join(projectDir, '.planning'), { recursive: true })
  if (opts.stateContent !== undefined) {
    writeFileSync(join(projectDir, '.planning', 'STATE.md'), opts.stateContent)
  }
  if (opts.todoContent !== undefined) {
    writeFileSync(join(projectDir, 'TODO.md'), opts.todoContent)
  }
  if (opts.todoPlanningContent !== undefined) {
    writeFileSync(join(projectDir, '.planning', 'TODO.md'), opts.todoPlanningContent)
  }
  if (opts.pendingCaptures !== undefined) {
    const pendingDir = join(projectDir, '.planning', 'todos', 'pending')
    mkdirSync(pendingDir, { recursive: true })
    for (const [filename, content] of Object.entries(opts.pendingCaptures)) {
      writeFileSync(join(pendingDir, filename), content)
    }
  }
  return projectDir
}

// Sample STATE.md content matching the real project format (from 03-RESEARCH.md § Observed STATE.md)
const SAMPLE_STATE_MD = `---
gsd_state_version: 1.0
milestone: v1.0
milestone_name: milestone
status: executing
stopped_at: Phase 3 UI-SPEC approved
last_updated: "2026-06-17T05:40:05.647Z"
last_activity: 2026-06-17
progress:
  total_phases: 5
  completed_phases: 2
  total_plans: 13
  completed_plans: 9
  percent: 40
---

# Project State

Some body content here.
`

// STATE.md with a real milestone name (not the sentinel)
const STATE_MD_WITH_MILESTONE = `---
status: planning
milestone_name: v1.0
last_activity: 2026-05-01
progress:
  completed_phases: 0
---
`

// STATE.md with completed_phases: 0 (phase 1 in progress)
const STATE_MD_PHASE_ONE = `---
status: planning
milestone_name: milestone
last_activity: 2026-01-15
progress:
  completed_phases: 0
---
`

// STATE.md with no progress block (phase should be null)
const STATE_MD_NO_PROGRESS = `---
status: complete
milestone_name: milestone
last_activity: 2026-03-10
---
`

// TODO.md with mix of checked and unchecked items
const TODO_MD_MIXED = `# Project TODOs

- [x] Completed item 1
- [ ] First unchecked item
- [x] Another completed item
- [ ] Second unchecked item
- [x] Yet another done item
- [ ] Third unchecked item
- [ ] Fourth unchecked item (should not appear — limit 3)
`

// TODO.md with more than 3 unchecked items
const TODO_MD_MANY = `- [ ] Item A
- [ ] Item B
- [ ] Item C
- [ ] Item D
- [ ] Item E
`

// TODO.md with no unchecked items (all checked)
const TODO_MD_ALL_CHECKED = `- [x] Done one
- [x] Done two
`

let tempDir: string   // DAILYDASH_CONFIG_DIR — holds config.json
let projectsDir: string  // base dir for fixture project directories

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'dailydash-notes-config-'))
  projectsDir = mkdtempSync(join(tmpdir(), 'dailydash-notes-projects-'))
  process.env.DAILYDASH_CONFIG_DIR = tempDir
  vi.resetModules()
})

afterEach(() => {
  vi.unstubAllGlobals()
  delete process.env.DAILYDASH_CONFIG_DIR
  rmSync(tempDir, { recursive: true, force: true })
  rmSync(projectsDir, { recursive: true, force: true })
  vi.resetModules()
})

function writeConfig(projectDirs: string[]) {
  writeFileSync(join(tempDir, 'config.json'), JSON.stringify({ projectDirs }))
}

// ─── NT-01: STATE.md parsing ──────────────────────────────────────────────────

describe('NT-01 — valid STATE.md: returns name, status, phase, last_activity', () => {
  it('returns name as basename of projectDir', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'my-project', { stateContent: SAMPLE_STATE_MD })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    expect(data.projects).toHaveLength(1)
    expect(data.projects[0].name).toBe('my-project')
    expect(data.projects[0].projectDir).toBe(projectDir)
  })

  it('returns status from STATE.md frontmatter', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'status-project', { stateContent: SAMPLE_STATE_MD })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    expect(data.projects[0].status).toBe('executing')
    expect(data.projects[0].stateAvailable).toBe(true)
  })

  it('returns phase as completed_phases + 1', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'phase-project', { stateContent: SAMPLE_STATE_MD })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    expect(data.projects[0].phase).toBe(3) // completed_phases=2 → phase 3
  })

  it('completed_phases: 0 → phase 1', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'phase1-project', { stateContent: STATE_MD_PHASE_ONE })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    expect(data.projects[0].phase).toBe(1)
  })

  it('absent progress block → phase null', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'no-progress-project', { stateContent: STATE_MD_NO_PROGRESS })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    expect(data.projects[0].phase).toBeNull()
  })
})

describe('NT-01 — milestone_name sentinel handling (Pitfall 3)', () => {
  it('milestone_name: "milestone" sentinel → milestone_name is null (not surfaced)', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'sentinel-project', { stateContent: SAMPLE_STATE_MD })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    // The sentinel 'milestone' must not be surfaced
    expect(data.projects[0].milestone_name).toBeNull()
  })

  it('real milestone_name (e.g., "v1.0") → surfaced as-is', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'milestone-project', { stateContent: STATE_MD_WITH_MILESTONE })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    expect(data.projects[0].milestone_name).toBe('v1.0')
  })
})

describe('NT-01 — last_activity normalization (Pitfall 4)', () => {
  it('date-only YYYY-MM-DD is normalized to ISO datetime with time component', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'date-project', { stateContent: SAMPLE_STATE_MD })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    const lastActivity = data.projects[0].last_activity
    expect(lastActivity).not.toBeNull()
    // Must have a time component — not bare YYYY-MM-DD
    expect(lastActivity).toMatch(/T\d\d:\d\d/)
    // Must parse to a valid Date
    expect(Number.isNaN(Date.parse(lastActivity!))).toBe(false)
  })

  it('last_activity parses to a valid Date (not NaN) after normalization', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'valid-date-project', { stateContent: STATE_MD_PHASE_ONE })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    const lastActivity = data.projects[0].last_activity
    expect(lastActivity).not.toBeNull()
    const parsed = new Date(lastActivity!)
    expect(parsed.getTime()).not.toBeNaN()
  })
})

describe('NT-01 — missing STATE.md graceful degrade', () => {
  it('missing .planning/STATE.md → stateAvailable:false, block still returned with name', async () => {
    // Create project directory structure WITHOUT state content
    const projectDir = writeFixtureProject(projectsDir, 'no-state-project', {
      // No stateContent — .planning/STATE.md does not exist
    })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    expect(data.projects).toHaveLength(1)
    const project = data.projects[0]
    expect(project.name).toBe('no-state-project')
    expect(project.stateAvailable).toBe(false)
    expect(project.status).toBeNull()
    expect(project.phase).toBeNull()
    expect(project.milestone_name).toBeNull()
    expect(project.last_activity).toBeNull()
  })
})

// ─── NT-02: TODO.md extraction ────────────────────────────────────────────────

describe('NT-02 — TODO.md with mixed items', () => {
  it('returns only unchecked "- [ ]" items, excluding "- [x]" checked items', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'todo-project', {
      stateContent: SAMPLE_STATE_MD,
      todoContent: TODO_MD_MIXED,
    })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    const project = data.projects[0]
    // Must not include any checked items
    for (const todo of project.todos) {
      expect(todo).not.toContain('[x]')
    }
    // Must include the unchecked items
    expect(project.todos).toContain('First unchecked item')
    expect(project.todos).toContain('Second unchecked item')
    expect(project.todos).toContain('Third unchecked item')
    expect(project.todosAvailable).toBe(true)
  })

  it('limits to first 3 unchecked items when more than 3 exist', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'many-todos-project', {
      stateContent: SAMPLE_STATE_MD,
      todoContent: TODO_MD_MANY,
    })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    expect(data.projects[0].todos).toHaveLength(3)
    expect(data.projects[0].todos[0]).toBe('Item A')
    expect(data.projects[0].todos[1]).toBe('Item B')
    expect(data.projects[0].todos[2]).toBe('Item C')
  })
})

describe('NT-02 — missing TODO.md fallback chain (D-08)', () => {
  it('missing TODO.md AND missing .planning/TODO.md → todosAvailable:false, todos:[], block present', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'no-todos-project', {
      stateContent: SAMPLE_STATE_MD,
      // No todoContent or todoPlanningContent
    })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    expect(data.projects).toHaveLength(1)
    const project = data.projects[0]
    expect(project.todosAvailable).toBe(false)
    expect(project.todos).toEqual([])
  })

  it('TODO.md absent but .planning/TODO.md present → fallback used, todos read from .planning/TODO.md', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'fallback-todos-project', {
      stateContent: SAMPLE_STATE_MD,
      // No todoContent at root
      todoPlanningContent: '- [ ] Fallback todo item\n- [ ] Another fallback item\n',
    })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    const project = data.projects[0]
    expect(project.todosAvailable).toBe(true)
    expect(project.todos).toContain('Fallback todo item')
    expect(project.todos).toContain('Another fallback item')
  })

  it('TODO.md present takes priority over .planning/TODO.md', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'priority-todos-project', {
      stateContent: SAMPLE_STATE_MD,
      todoContent: '- [ ] Root todo item\n',
      todoPlanningContent: '- [ ] Planning todo item\n',
    })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    const project = data.projects[0]
    expect(project.todos).toContain('Root todo item')
    expect(project.todos).not.toContain('Planning todo item')
  })
})

// ─── NT-01 + NT-02: Multiple projects ────────────────────────────────────────

describe('NT-01 — multiple configured projectDirs', () => {
  it('returns one block per configured projectDir', async () => {
    const projectA = writeFixtureProject(projectsDir, 'project-a', { stateContent: SAMPLE_STATE_MD })
    const projectB = writeFixtureProject(projectsDir, 'project-b', { stateContent: STATE_MD_WITH_MILESTONE })
    writeConfig([projectA, projectB])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    expect(data.projects).toHaveLength(2)
    const names = data.projects.map((p) => p.name)
    expect(names).toContain('project-a')
    expect(names).toContain('project-b')
  })

  it('empty projectDirs → { projects: [] }, no throw', async () => {
    writeConfig([])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    expect(data.projects).toEqual([])
  })
})

// ─── NT-01: getOrFetch unconditionally calls fetch() ─────────────────────────

describe('NT-01 — getOrFetch: no cache (D-12)', () => {
  it('getOrFetch calls fetch() unconditionally (no cache)', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'nocache-project', { stateContent: SAMPLE_STATE_MD })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const result1 = await notesProvider.getOrFetch(60_000)
    const result2 = await notesProvider.getOrFetch(60_000)

    // Both should return valid data (no cache means fresh reads each time)
    expect(result1.projects).toHaveLength(1)
    expect(result2.projects).toHaveLength(1)
  })

  it('sets lastFetchedAt after fetch()', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'ts-project', { stateContent: SAMPLE_STATE_MD })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    expect(notesProvider.lastFetchedAt).toBeNull()

    await notesProvider.fetch()

    expect(notesProvider.lastFetchedAt).toBeInstanceOf(Date)
  })
})

// ─── NT-01: stateAvailable semantics ─────────────────────────────────────────

describe('NT-01 — stateAvailable flag', () => {
  it('stateAvailable is true when STATE.md exists and has parseable fields', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'avail-project', { stateContent: SAMPLE_STATE_MD })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    expect(data.projects[0].stateAvailable).toBe(true)
  })

  it('stateAvailable is false when STATE.md is absent', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'unavail-project')
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    expect(data.projects[0].stateAvailable).toBe(false)
  })
})

// ─── NT-02: todosAvailable flag ───────────────────────────────────────────────

describe('NT-02 — todosAvailable flag', () => {
  it('todosAvailable is true when a TODO file exists (even if all items are checked)', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'all-checked-project', {
      stateContent: SAMPLE_STATE_MD,
      todoContent: TODO_MD_ALL_CHECKED,
    })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    // File exists → todosAvailable true, but todos array is empty (all checked)
    expect(data.projects[0].todosAvailable).toBe(true)
    expect(data.projects[0].todos).toEqual([])
  })

  it('todosAvailable is false when no TODO file exists in either location', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'no-todo-file-project', {
      stateContent: SAMPLE_STATE_MD,
    })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    expect(data.projects[0].todosAvailable).toBe(false)
  })
})

// ─── NT-02: GSD pending captures (.planning/todos/pending) — quick-260617-38l ──

describe('NT-02 — GSD pending captures (.planning/todos/pending)', () => {
  it('surfaces pending captures when no TODO.md exists', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'captures-only-project', {
      stateContent: SAMPLE_STATE_MD,
      pendingCaptures: {
        'facts-strip-rework.md': '# Rework the facts strip\n\nSome details here.\n',
      },
    })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    const project = data.projects[0]
    expect(project.todosAvailable).toBe(true)
    expect(project.todos).toContain('Rework the facts strip')
  })

  it('uses the first "# " heading as the title when present', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'heading-title-project', {
      pendingCaptures: {
        'a-capture.md': 'frontmatter junk\n# Real Heading Title\n## subheading not used\n',
      },
    })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    expect(data.projects[0].todos).toContain('Real Heading Title')
  })

  it('falls back to the kebab/underscore filename (spaced) when there is no heading', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'filename-title-project', {
      pendingCaptures: {
        'fix-login_flow.md': 'no markdown heading in this file\njust body text\n',
      },
    })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    expect(data.projects[0].todos).toContain('fix login flow')
  })

  it('respects the first-3 cap across TODO.md items + pending captures combined', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'merged-cap-project', {
      // 2 unchecked TODO.md items
      todoContent: '- [ ] Todo one\n- [ ] Todo two\n',
      // 3 pending captures — only 1 slot remains after the 2 TODO.md items
      pendingCaptures: {
        '01-first.md': '# Capture one\n',
        '02-second.md': '# Capture two\n',
        '03-third.md': '# Capture three\n',
      },
    })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    const project = data.projects[0]
    expect(project.todos).toHaveLength(3)
    // TODO.md items come first
    expect(project.todos[0]).toBe('Todo one')
    expect(project.todos[1]).toBe('Todo two')
    // Exactly one capture fills the remaining slot, sorted by filename
    expect(project.todos[2]).toBe('Capture one')
  })

  it('todosAvailable is true when ONLY pending captures exist (no TODO file)', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'captures-availability-project', {
      pendingCaptures: { 'x.md': '# Something to do\n' },
    })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    expect(data.projects[0].todosAvailable).toBe(true)
  })

  it('missing .planning/todos/pending dir degrades cleanly (no throw, no todos)', async () => {
    const projectDir = writeFixtureProject(projectsDir, 'no-pending-dir-project', {
      stateContent: SAMPLE_STATE_MD,
    })
    writeConfig([projectDir])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    const project = data.projects[0]
    expect(project.todos).toEqual([])
    expect(project.todosAvailable).toBe(false)
  })
})

// ─── Ordering: projects without usable STATE.md sort to the bottom ─────────────

describe('ordering — projects with no usable STATE.md sort to the bottom', () => {
  it('places all stateAvailable=true projects before any stateAvailable=false project', async () => {
    // Interleave has-state / no-state in config order: B has none, A has state,
    // D has none, C has state.
    const b = writeFixtureProject(projectsDir, 'b-no-state', {})
    const a = writeFixtureProject(projectsDir, 'a-has-state', { stateContent: SAMPLE_STATE_MD })
    const d = writeFixtureProject(projectsDir, 'd-no-state', {})
    const c = writeFixtureProject(projectsDir, 'c-has-state', { stateContent: SAMPLE_STATE_MD })
    writeConfig([b, a, d, c])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    // No stateAvailable=false project appears before a stateAvailable=true one.
    const firstUnavailable = data.projects.findIndex((p) => !p.stateAvailable)
    const lastAvailable = data.projects.map((p) => p.stateAvailable).lastIndexOf(true)
    expect(firstUnavailable).toBeGreaterThan(lastAvailable)
  })

  it('preserves config order within each group (stable sort)', async () => {
    const b = writeFixtureProject(projectsDir, 'b-no-state', {})
    const a = writeFixtureProject(projectsDir, 'a-has-state', { stateContent: SAMPLE_STATE_MD })
    const d = writeFixtureProject(projectsDir, 'd-no-state', {})
    const c = writeFixtureProject(projectsDir, 'c-has-state', { stateContent: SAMPLE_STATE_MD })
    writeConfig([b, a, d, c])

    const { notesProvider } = await import('./notes.js')
    const data = await notesProvider.fetch()

    // has-state group keeps config order (a before c); no-state group keeps config order (b before d)
    expect(data.projects.map((p) => p.name)).toEqual([
      'a-has-state',
      'c-has-state',
      'b-no-state',
      'd-no-state',
    ])
  })
})
