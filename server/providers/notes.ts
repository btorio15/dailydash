import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join, basename, isAbsolute } from 'node:path'
import type { PanelProvider } from './types.js'
import { loadConfig } from '../config/loader.js'

// ─── Public types (consumed by route + client hook shape) ────────────────────

export interface NoteProject {
  projectDir: string
  name: string                  // last path segment of projectDir (basename)
  status: string | null         // from STATE.md frontmatter 'status'
  phase: number | null          // completed_phases + 1; null if progress block absent
  milestone_name: string | null // null or sentinel 'milestone' → not displayed (Pitfall 3)
  last_activity: string | null  // ISO-extended "YYYY-MM-DDT12:00:00.000Z" or null (Pitfall 4)
  todos: string[]               // first 3 unchecked "- [ ]" items (may be empty → "No TODOs")
  stateAvailable: boolean       // false → D-10 graceful degrade "No status"
  todosAvailable: boolean       // false → D-10 graceful degrade "No TODOs"
}

export interface NotesData {
  projects: NoteProject[]
}

// ─── Internal types ──────────────────────────────────────────────────────────

interface StateFields {
  status: string | null
  milestone_name: string | null
  last_activity: string | null
  phase: number | null
}

// ─── Frontmatter parser — hand-rolled, zero dependency ───────────────────────
//
// No gray-matter / js-yaml dependency (CLAUDE.md constraint, RESEARCH § No new packages).
// Extracts only the 4 fields the panel needs from the YAML frontmatter block.
// Tolerant of format drift — unknown keys are silently ignored.
// Tested against actual .planning/STATE.md format (03-RESEARCH § Observed STATE.md).

export function parseStateMd(content: string): StateFields {
  const result: StateFields = {
    status: null,
    milestone_name: null,
    last_activity: null,
    phase: null,
  }

  // Match the leading --- ... --- frontmatter block
  const match = content.match(/^---\n([\s\S]*?)\n---/)
  if (!match) return result

  const frontmatter = match[1]

  // Line-scan flat key: value pairs; skip indented lines (nested YAML blocks like 'progress:')
  for (const line of frontmatter.split('\n')) {
    // Skip indented lines (progress block contents like '  completed_phases: 2')
    if (line.startsWith(' ') || line.startsWith('\t')) continue

    const kv = line.match(/^([a-z_]+):\s*(.*)$/)
    if (!kv) continue

    const [, key, rawVal] = kv
    // Strip surrounding quotes if present, then trim
    const val = rawVal.replace(/^["']|["']$/g, '').trim()

    if (key === 'status') {
      result.status = val || null
    }
    if (key === 'milestone_name') {
      // Pitfall 3: 'milestone' is the sentinel default — do NOT surface it.
      // WR-03: compare case-insensitively so 'Milestone'/'MILESTONE' are also
      // treated as the sentinel. (val is already .trim()-ed above, so surrounding
      // whitespace is handled.)
      if (val && val.toLowerCase() !== 'milestone') {
        result.milestone_name = val
      }
      // Otherwise leave as null
    }
    if (key === 'last_activity') {
      result.last_activity = val || null
    }
  }

  // Extract phase from the nested progress block.
  // completed_phases + 1 = current/active phase (per D-06, confirmed: completed=2 → Phase 3).
  // WR-04: only match `completed_phases` lines that are INDENTED under a `progress:`
  // block, rather than a global regex over the whole frontmatter (which would grab the
  // first match anywhere, including unrelated/commented/per-milestone keys). If the
  // progress block carries more than one distinct value, treat it as ambiguous → null
  // rather than silently using the first.
  let inProgressBlock = false
  const completedValues: number[] = []
  for (const line of frontmatter.split('\n')) {
    if (/^progress:\s*$/.test(line)) {
      inProgressBlock = true
      continue
    }
    // A non-indented, non-blank line ends the progress block.
    if (inProgressBlock && line.trim() !== '' && !/^[ \t]/.test(line)) {
      inProgressBlock = false
    }
    if (inProgressBlock) {
      const m = line.match(/^[ \t]+completed_phases:\s*(\d+)\s*$/)
      if (m) {
        completedValues.push(parseInt(m[1], 10))
      }
    }
  }
  const distinct = [...new Set(completedValues)]
  if (distinct.length === 1) {
    result.phase = distinct[0] + 1
  }
  // 0 matches → no progress block (phase stays null); >1 distinct → ambiguous → null

  // Pitfall 4: Normalize last_activity date-only string to full ISO datetime.
  // STATE.md writes 'YYYY-MM-DD'; new Date('YYYY-MM-DD') parses as midnight UTC,
  // causing off-by-one ("1d ago") for users west of UTC. Use noon UTC to minimize
  // timezone-induced error across UTC-12 to UTC+12.
  if (result.last_activity) {
    const val = result.last_activity
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
      // Date-only: append noon UTC
      result.last_activity = `${val}T12:00:00.000Z`
    } else {
      // Full or partial datetime: validate it parses; set null if invalid.
      // WR-05: when it parses, normalize to canonical ISO via toISOString() so the
      // contract on the type (line 14: always full ISO datetime or null) actually
      // holds. Otherwise lenient values like '2026-06' would be shipped raw to the
      // client, where formatLastUpdated does a locale/TZ-dependent parse of a partial
      // date. toISOString() pins them to a single canonical UTC instant.
      const parsed = new Date(val)
      result.last_activity = Number.isNaN(parsed.getTime())
        ? null
        : parsed.toISOString()
    }
  }

  return result
}

// ─── TODO extraction — Pattern 3 from 03-RESEARCH.md ─────────────────────────

export function extractUncheckedTodos(content: string, limit = 3): string[] {
  const todos: string[] = []
  for (const line of content.split('\n')) {
    // Match "- [ ] text" (optional leading whitespace)
    const m = line.match(/^\s*-\s+\[\s\]\s+(.+)$/)
    if (m) {
      todos.push(m[1].trim())
      if (todos.length >= limit) break
    }
  }
  return todos
}

// D-08: try <projectDir>/TODO.md first, then <projectDir>/.planning/TODO.md fallback
// Returns { todos, found } where found=true if a TODO file existed
export function readTodos(
  projectDir: string,
  limit = 3,
): { todos: string[]; found: boolean } {
  for (const rel of ['TODO.md', '.planning/TODO.md']) {
    const p = join(projectDir, rel)
    if (existsSync(p)) {
      try {
        const todos = extractUncheckedTodos(readFileSync(p, 'utf-8'), limit)
        return { todos, found: true }
      } catch {
        // Treat as missing (D-10: degrade-don't-crash)
      }
    }
  }
  return { todos: [], found: false }
}

// ─── GSD captured todos (quick-260617-38l) ───────────────────────────────────
//
// Surfaces todos captured via /gsd:capture, which live as individual markdown
// files under <projectDir>/.planning/todos/pending/*.md — a different location
// and format from TODO.md (deliberately deferred in 03-RESEARCH, added here).
// Title = first markdown '# ' H1 heading; else the filename (sans .md) with
// '-'/'_' separators turned into spaces. Files are read in filename-sorted order
// for deterministic output. Missing dir / unreadable file degrades silently.
export function readPendingCaptures(projectDir: string, limit = 3): string[] {
  if (limit <= 0) return []
  const dir = join(projectDir, '.planning', 'todos', 'pending')
  if (!existsSync(dir)) return []

  let files: string[]
  try {
    files = readdirSync(dir)
      .filter((f) => f.endsWith('.md'))
      .sort()
  } catch {
    return [] // unreadable dir → degrade (D-10)
  }

  const titles: string[] = []
  for (const f of files) {
    try {
      const content = readFileSync(join(dir, f), 'utf-8')
      const heading = content.match(/^#\s+(.+)$/m)
      const title = heading
        ? heading[1].trim()
        : f.replace(/\.md$/, '').replace(/[-_]+/g, ' ').trim()
      if (title) titles.push(title)
    } catch {
      // skip unreadable capture file (degrade)
    }
    if (titles.length >= limit) break
  }
  return titles
}

// ─── Per-project read ─────────────────────────────────────────────────────────

function readProject(projectDir: string): NoteProject {
  // WR-01: only absolute projectDirs are read from disk. A relative path resolves
  // against process.cwd() (unstable, confusing) and the provider claims path-traversal
  // is mitigated (T-01-05) — honoring that claim means refusing non-absolute paths
  // rather than handing them to readFileSync. Degrade (mark unavailable) instead of
  // throwing, consistent with D-10 degrade-don't-crash.
  if (!isAbsolute(projectDir)) {
    return degradedProject(projectDir)
  }

  const name = basename(projectDir)
  const statePath = join(projectDir, '.planning', 'STATE.md')

  let status: string | null = null
  let phase: number | null = null
  let milestone_name: string | null = null
  let last_activity: string | null = null
  let stateAvailable = false

  if (existsSync(statePath)) {
    try {
      const content = readFileSync(statePath, 'utf-8')
      const fields = parseStateMd(content)
      // stateAvailable = true if STATE.md exists AND we got at least one non-null field
      if (fields.status !== null || fields.phase !== null || fields.last_activity !== null) {
        stateAvailable = true
      }
      status = fields.status
      phase = fields.phase
      milestone_name = fields.milestone_name
      last_activity = fields.last_activity
    } catch {
      // File exists but unreadable — degrade (D-10)
    }
  }

  // D-08: first-3 unchecked across the COMBINED sources. TODO.md / .planning/TODO.md
  // items come first; GSD pending captures fill any remaining slots (quick-260617-38l).
  const { todos: fileTodos, found: todoFileFound } = readTodos(projectDir)
  const remaining = 3 - fileTodos.length
  const pendingTodos = remaining > 0 ? readPendingCaptures(projectDir, remaining) : []
  const todos = [...fileTodos, ...pendingTodos]
  // todosAvailable: true if EITHER source yielded a result (a TODO file existed, or
  // at least one pending capture was surfaced).
  const todosAvailable = todoFileFound || pendingTodos.length > 0

  return {
    projectDir,
    name,
    status,
    phase,
    milestone_name,
    last_activity,
    todos,
    stateAvailable,
    todosAvailable,
  }
}

function degradedProject(projectDir: string): NoteProject {
  return {
    projectDir,
    name: basename(projectDir),
    status: null,
    phase: null,
    milestone_name: null,
    last_activity: null,
    todos: [],
    stateAvailable: false,
    todosAvailable: false,
  }
}

// ─── Provider class ───────────────────────────────────────────────────────────

export class NotesProvider implements PanelProvider<NotesData> {
  readonly id = 'notes'
  lastFetchedAt: Date | null = null

  async fetch(): Promise<NotesData> {
    const config = loadConfig()
    const projects: NoteProject[] = []

    for (const projectDir of config.projectDirs) {
      // Per-project degrade: never let one bad project crash the whole provider (T-03-06, D-10)
      try {
        projects.push(readProject(projectDir))
      } catch {
        projects.push(degradedProject(projectDir))
      }
    }

    // Sort projects with no usable STATE.md (the panel's "No status" degrade) to the
    // bottom, keeping projects that have a readable STATE.md on top. Array.prototype.sort
    // is stable in Node, so the original config (projectDirs) order is preserved within
    // each group.
    projects.sort((a, b) => Number(b.stateAvailable) - Number(a.stateAvailable))

    this.lastFetchedAt = new Date()
    return { projects }
  }

  // D-12: no cache — filesystem reads are cheap, no rate limit
  async getOrFetch(_maxAgeMs: number): Promise<NotesData> {
    return this.fetch()
  }
}

// A4: Singleton export — never re-instantiate per request
export const notesProvider = new NotesProvider()
