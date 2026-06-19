import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * todo-sync CLI tests — exercise the graceful-degrade paths that require NO live
 * Claude API call:
 *   - no projectDirs configured
 *   - anthropicApiKey missing
 *   - projectDir missing .planning/STATE.md
 *   - unchanged hash → skipped
 *
 * Harness mirrors notes.test.ts / uptime.test.ts: temp config dir via
 * DAILYDASH_CONFIG_DIR, vi.resetModules() for clean state, dynamic import after
 * env set, captured console.log.
 */

let configDir: string
let projectsRoot: string
let logSpy: ReturnType<typeof vi.spyOn>
let logs: string[]

function writeConfig(cfg: Record<string, unknown>): void {
  writeFileSync(join(configDir, 'config.json'), JSON.stringify(cfg))
}

function writeSecrets(secrets: Record<string, unknown>): void {
  writeFileSync(join(configDir, 'secrets.json'), JSON.stringify(secrets))
}

function writeProject(name: string, opts: { state?: string; roadmap?: string } = {}): string {
  const dir = join(projectsRoot, name)
  mkdirSync(join(dir, '.planning'), { recursive: true })
  if (opts.state !== undefined) {
    writeFileSync(join(dir, '.planning', 'STATE.md'), opts.state)
  }
  if (opts.roadmap !== undefined) {
    writeFileSync(join(dir, '.planning', 'ROADMAP.md'), opts.roadmap)
  }
  return dir
}

beforeEach(() => {
  vi.resetModules()
  configDir = mkdtempSync(join(tmpdir(), 'tsync-cfg-'))
  projectsRoot = mkdtempSync(join(tmpdir(), 'tsync-proj-'))
  process.env.DAILYDASH_CONFIG_DIR = configDir
  logs = []
  logSpy = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
    logs.push(args.map(String).join(' '))
  })
})

afterEach(() => {
  logSpy.mockRestore()
  rmSync(configDir, { recursive: true, force: true })
  rmSync(projectsRoot, { recursive: true, force: true })
  delete process.env.DAILYDASH_CONFIG_DIR
})

describe('runSync graceful-degrade paths (no API)', () => {
  it('logs "no projects configured" and writes nothing when projectDirs is empty', async () => {
    writeConfig({ projectDirs: [] })
    writeSecrets({ anthropicApiKey: 'sk-test' })
    const { runSync } = await import('./todo-sync.js')
    await runSync()
    expect(logs.join('\n')).toMatch(/no projects configured/)
  })

  it('logs skipped-no-key once and writes no TODO.md when anthropicApiKey missing', async () => {
    const proj = writeProject('alpha', { state: '# state\nsome content' })
    writeConfig({ projectDirs: [proj] })
    writeSecrets({})
    const { runSync } = await import('./todo-sync.js')
    await runSync()
    expect(logs.join('\n')).toMatch(/skipped-no-key/)
    expect(existsSync(join(proj, '.planning', 'TODO.md'))).toBe(false)
    // never touches root TODO.md
    expect(existsSync(join(proj, 'TODO.md'))).toBe(false)
  })

  it('logs skipped-no-state for a project lacking STATE.md and continues to others', async () => {
    const noState = writeProject('beta') // no STATE.md
    const withState = writeProject('gamma', { state: '# state' })
    writeConfig({ projectDirs: [noState, withState] })
    writeSecrets({ anthropicApiKey: 'sk-test' })
    const { runSync } = await import('./todo-sync.js')
    // We pass a stubbed synthesizer so no real API call happens.
    await runSync({ synthesize: async () => '- [ ] do the thing' })
    const joined = logs.join('\n')
    expect(joined).toMatch(/skipped-no-state: beta/)
    expect(existsSync(join(noState, '.planning', 'TODO.md'))).toBe(false)
  })

  it('skips a project whose hash is unchanged without calling synthesize', async () => {
    const proj = writeProject('delta', { state: '# state\nstable content' })
    writeConfig({ projectDirs: [proj] })
    writeSecrets({ anthropicApiKey: 'sk-test' })
    let calls = 0
    const synthesize = async () => {
      calls++
      return '- [ ] first item'
    }
    const mod = await import('./todo-sync.js')
    // First run: synthesizes + writes + stores hash.
    await mod.runSync({ synthesize })
    expect(calls).toBe(1)
    const todoPath = join(proj, '.planning', 'TODO.md')
    expect(existsSync(todoPath)).toBe(true)
    expect(readFileSync(todoPath, 'utf-8')).toMatch(/do not edit by hand/)
    expect(readFileSync(todoPath, 'utf-8')).toMatch(/- \[ \] first item/)
    // Second run, same inputs: hash matches → no synthesize call.
    logs = []
    await mod.runSync({ synthesize })
    expect(calls).toBe(1)
    expect(logs.join('\n')).toMatch(/skipped-unchanged: delta/)
  })

  it('writes .planning/TODO.md (never root TODO.md) with marker header on change', async () => {
    const proj = writeProject('epsilon', { state: '# state\nnew content here' })
    writeConfig({ projectDirs: [proj] })
    writeSecrets({ anthropicApiKey: 'sk-test' })
    const { runSync } = await import('./todo-sync.js')
    await runSync({ synthesize: async () => '- [ ] alpha\n- [ ] beta' })
    const planningTodo = join(proj, '.planning', 'TODO.md')
    expect(existsSync(planningTodo)).toBe(true)
    const body = readFileSync(planningTodo, 'utf-8')
    expect(body.startsWith('<!-- generated by dailydash todo-sync — do not edit by hand -->')).toBe(true)
    expect(body).toMatch(/- \[ \] alpha/)
    expect(existsSync(join(proj, 'TODO.md'))).toBe(false)
  })

  it('one project erroring does not abort the others and does not store its hash', async () => {
    const bad = writeProject('bad', { state: '# state\nbad' })
    const good = writeProject('good', { state: '# state\ngood' })
    writeConfig({ projectDirs: [bad, good] })
    writeSecrets({ anthropicApiKey: 'sk-test' })
    const { runSync } = await import('./todo-sync.js')
    const synthesize = async (combined: string) => {
      if (combined.includes('bad')) throw new Error('boom')
      return '- [ ] good item'
    }
    await runSync({ synthesize })
    const joined = logs.join('\n')
    expect(joined).toMatch(/error: bad/)
    expect(joined).toMatch(/synthesized: good/)
    expect(existsSync(join(good, '.planning', 'TODO.md'))).toBe(true)
    expect(existsSync(join(bad, '.planning', 'TODO.md'))).toBe(false)
  })
})
