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

  it('logs skipped-no-key once and writes no TODO.md when synthesizer:"api" and anthropicApiKey missing', async () => {
    const proj = writeProject('alpha', { state: '# state\nsome content' })
    // skipped-no-key now applies ONLY under the explicit API opt-in (260618-rhp).
    writeConfig({ projectDirs: [proj], todoSync: { synthesizer: 'api' } })
    writeSecrets({})
    // Fake claude-code exec to PROVE it is never called on the API path.
    let claudeCalls = 0
    const claudeExec = async () => {
      claudeCalls++
      return { stdout: '- [ ] should not run', code: 0 }
    }
    const { runSync } = await import('./todo-sync.js')
    await runSync({ claudeExec })
    expect(logs.join('\n')).toMatch(/skipped-no-key/)
    expect(claudeCalls).toBe(0)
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

describe('runSync claude-code default synthesizer (260618-rhp, fake exec — no real claude)', () => {
  it('default config selects claude-code, writes TODO.md, never touches the API key', async () => {
    const proj = writeProject('omega', { state: '# state\nclaude-code default' })
    // No todoSync key → defaults to claude-code. No anthropicApiKey present.
    writeConfig({ projectDirs: [proj] })
    writeSecrets({})
    let received: { bin?: string; args?: string[]; stdin?: string; env?: NodeJS.ProcessEnv } = {}
    const claudeExec = async (
      bin: string,
      args: string[],
      stdin: string,
      env: NodeJS.ProcessEnv,
    ) => {
      received = { bin, args, stdin, env }
      return { stdout: '- [ ] from claude-code\n', code: 0 }
    }
    const { runSync } = await import('./todo-sync.js')
    await runSync({ claudeExec })
    const joined = logs.join('\n')
    // claude-code selected → synthesized; NO skipped-no-key (API key never required).
    expect(joined).toMatch(/synthesized: omega/)
    expect(joined).not.toMatch(/skipped-no-key/)
    const todoPath = join(proj, '.planning', 'TODO.md')
    expect(existsSync(todoPath)).toBe(true)
    const body = readFileSync(todoPath, 'utf-8')
    expect(body.startsWith('<!-- generated by dailydash todo-sync — do not edit by hand -->')).toBe(true)
    expect(body).toMatch(/- \[ \] from claude-code/)
    // never touches root TODO.md
    expect(existsSync(join(proj, 'TODO.md'))).toBe(false)
    // args carry the verified CLI flags
    expect(received.args).toContain('-p')
    expect(received.args).toContain('--model')
    expect(received.args).toContain('--output-format')
    expect(received.args).toContain('text')
    expect(received.args).toContain('--append-system-prompt')
    // untrusted doc text travels via STDIN, never argv (T-rhp-03)
    expect(received.stdin).toMatch(/<planning-docs>/)
    expect((received.args ?? []).join(' ')).not.toMatch(/planning-docs/)
    // child env has ANTHROPIC_API_KEY removed (T-rhp-01)
    expect(received.env && 'ANTHROPIC_API_KEY' in received.env).toBe(false)
  })

  it('claude-code missing binary → skipped-no-claude, exit 0, no TODO.md, no crash, no API fallback', async () => {
    const proj = writeProject('nodist', { state: '# state\nno claude here' })
    writeConfig({ projectDirs: [proj] })
    writeSecrets({})
    const { runSync, NoClaudeBinaryError } = await import('./todo-sync.js')
    const claudeExec = async () => {
      throw new NoClaudeBinaryError('claude binary not found: claude')
    }
    // Must not throw (exit 0 path).
    await runSync({ claudeExec })
    const joined = logs.join('\n')
    expect(joined).toMatch(/skipped-no-claude: nodist/)
    expect(joined).not.toMatch(/error: nodist/)
    expect(existsSync(join(proj, '.planning', 'TODO.md'))).toBe(false)
    expect(existsSync(join(proj, 'TODO.md'))).toBe(false)
  })

  it('claude-code non-zero exit → error, continues, no TODO.md, hash not stored (retries)', async () => {
    const proj = writeProject('failer', { state: '# state\nclaude exits nonzero' })
    writeConfig({ projectDirs: [proj] })
    writeSecrets({})
    let calls = 0
    // Mirror the real defaultClaudeExec contract: non-zero exit → rejected promise.
    const claudeExec = async () => {
      calls++
      throw new Error('claude exited 1: boom')
    }
    const mod = await import('./todo-sync.js')
    await mod.runSync({ claudeExec })
    const joined = logs.join('\n')
    expect(joined).toMatch(/error: failer/)
    expect(joined).not.toMatch(/skipped-no-claude: failer/)
    expect(existsSync(join(proj, '.planning', 'TODO.md'))).toBe(false)
    expect(calls).toBe(1)
    // Hash not stored → next run retries (calls increments again).
    logs = []
    await mod.runSync({ claudeExec })
    expect(calls).toBe(2)
    expect(logs.join('\n')).toMatch(/error: failer/)
  })

  it('synthesizer:"api" + missing key → skipped-no-key, claude-code exec NOT invoked', async () => {
    const proj = writeProject('apiopt', { state: '# state\napi opt-in no key' })
    writeConfig({ projectDirs: [proj], todoSync: { synthesizer: 'api' } })
    writeSecrets({})
    let claudeCalls = 0
    const claudeExec = async () => {
      claudeCalls++
      return { stdout: '- [ ] nope', code: 0 }
    }
    const { runSync } = await import('./todo-sync.js')
    await runSync({ claudeExec })
    expect(logs.join('\n')).toMatch(/skipped-no-key/)
    expect(claudeCalls).toBe(0)
    expect(existsSync(join(proj, '.planning', 'TODO.md'))).toBe(false)
  })
})
