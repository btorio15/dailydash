/**
 * server/config/schemas.test.ts — Zod AppConfigSchema tests
 *
 * Covers:
 *   D-10: quickLinks[].url accepts custom app schemes (spotify://, discord://, etc.)
 *   T-05-03: empty string is still rejected by z.string().min(1)
 *   Regression: standard http(s) URLs still parse correctly
 */
import { describe, it, expect } from 'vitest'
import { AppConfigSchema } from './schemas.js'

describe('AppConfigSchema — quickLinks url validator (D-10)', () => {
  it('accepts a custom app-scheme url (spotify://)', () => {
    const result = AppConfigSchema.parse({
      quickLinks: [{ label: 'Spotify', url: 'spotify://' }],
    })
    expect(result.quickLinks).toHaveLength(1)
    expect(result.quickLinks[0].url).toBe('spotify://')
    expect(result.quickLinks[0].label).toBe('Spotify')
  })

  it('accepts an obsidian:// app-scheme url', () => {
    const result = AppConfigSchema.parse({
      quickLinks: [{ label: 'Obsidian', url: 'obsidian://', icon: 'BookOpen' }],
    })
    expect(result.quickLinks[0].url).toBe('obsidian://')
    expect(result.quickLinks[0].icon).toBe('BookOpen')
  })

  it('accepts a steam://open/main app-scheme url', () => {
    const result = AppConfigSchema.parse({
      quickLinks: [{ label: 'Steam', url: 'steam://open/main', icon: 'Gamepad2' }],
    })
    expect(result.quickLinks[0].url).toBe('steam://open/main')
  })

  it('accepts a standard https:// url (regression)', () => {
    const result = AppConfigSchema.parse({
      quickLinks: [{ label: 'GitHub', url: 'https://github.com' }],
    })
    expect(result.quickLinks[0].url).toBe('https://github.com')
  })

  it('accepts a standard http:// url (regression)', () => {
    const result = AppConfigSchema.parse({
      quickLinks: [{ label: 'Local', url: 'http://localhost:3000' }],
    })
    expect(result.quickLinks[0].url).toBe('http://localhost:3000')
  })

  it('rejects an empty string url (T-05-03)', () => {
    expect(() =>
      AppConfigSchema.parse({
        quickLinks: [{ label: 'X', url: '' }],
      })
    ).toThrow()
  })

  it('quickLinks defaults to [] when omitted', () => {
    const result = AppConfigSchema.parse({})
    expect(result.quickLinks).toEqual([])
  })

  it('does NOT relax agentEndpoints — still requires z.string().url()', () => {
    // agentEndpoints should still reject a non-URL value
    expect(() =>
      AppConfigSchema.parse({
        agentEndpoints: ['not-a-url'],
      })
    ).toThrow()
  })

  it('accepts a valid agentEndpoint url (regression)', () => {
    const result = AppConfigSchema.parse({
      agentEndpoints: ['http://localhost:9000'],
    })
    expect(result.agentEndpoints[0]).toBe('http://localhost:9000')
  })
})

describe('AppConfigSchema — todoSync synthesizer config (260618-rhp)', () => {
  it('defaults todoSync to claude-code + haiku when absent (D-01)', () => {
    const result = AppConfigSchema.parse({})
    expect(result.todoSync).toEqual({ synthesizer: 'claude-code', model: 'haiku' })
  })

  it('accepts synthesizer:"api" opt-in', () => {
    const result = AppConfigSchema.parse({ todoSync: { synthesizer: 'api' } })
    expect(result.todoSync.synthesizer).toBe('api')
    // model still defaults
    expect(result.todoSync.model).toBe('haiku')
  })

  it('accepts a custom model override', () => {
    const result = AppConfigSchema.parse({ todoSync: { model: 'sonnet' } })
    expect(result.todoSync.synthesizer).toBe('claude-code')
    expect(result.todoSync.model).toBe('sonnet')
  })

  it('rejects an unknown synthesizer value', () => {
    expect(() =>
      AppConfigSchema.parse({ todoSync: { synthesizer: 'openai' } }),
    ).toThrow()
  })

  it('rejects an empty model string', () => {
    expect(() => AppConfigSchema.parse({ todoSync: { model: '' } })).toThrow()
  })
})
