import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * DestinationProvider tests — unit tests for TRV-01, TRV-02, TRV-03, TRV-05.
 *
 * Uses the temp-dir + env-override harness from agents.test.ts:
 *   - mkdtempSync + DAILYDASH_CONFIG_DIR for isolated config + vault dir
 *   - vi.resetModules() in beforeEach/afterEach for clean module state
 *   - Dynamic import (await import('./destination.js')) AFTER env is set
 */

// ─── Fixture helpers ──────────────────────────────────────────────────────────

interface VaultFixtureOpts {
  runStatusContent?: string
  dailyPicksContent?: string
  destNote?: { name: string; content: string }
  imageSlug?: string
}

function writeVaultFixture(vaultDir: string, opts: VaultFixtureOpts): void {
  mkdirSync(join(vaultDir, '_meta'), { recursive: true })
  mkdirSync(join(vaultDir, 'Maps'), { recursive: true })
  mkdirSync(join(vaultDir, 'Destinations'), { recursive: true })
  mkdirSync(join(vaultDir, 'Attachments'), { recursive: true })

  if (opts.runStatusContent !== undefined) {
    writeFileSync(join(vaultDir, '_meta', 'run-status.md'), opts.runStatusContent, 'utf-8')
  }
  if (opts.dailyPicksContent !== undefined) {
    writeFileSync(join(vaultDir, 'Maps', 'Daily Picks.md'), opts.dailyPicksContent, 'utf-8')
  }
  if (opts.destNote) {
    writeFileSync(
      join(vaultDir, 'Destinations', `${opts.destNote.name}.md`),
      opts.destNote.content,
      'utf-8',
    )
  }
  if (opts.imageSlug) {
    writeFileSync(
      join(vaultDir, 'Attachments', `${opts.imageSlug}-1.jpg`),
      'FAKE_IMAGE',
      'utf-8',
    )
  }
}

const VALLETTA_NOTE = `---
type: destination
title: Valletta
country: "[[Malta]]"
continent: "[[Europe]]"
region: Southern Europe
status: idea
best_seasons: [spring, autumn]
tags: [destination, europe, malta, history, architecture, island, city]
created: 2026-06-20
source: daily-pick
---

# Valletta, Malta

> The world's smallest EU capital packs six centuries of Baroque grandeur, crusader knights, and Caravaggio masterpieces into one golden-stone peninsula.

## Overview

Valletta is the capital of Malta.
`

const KYOTO_NOTE = `---
type: destination
title: Kyoto
country: "[[Japan]]"
continent: "[[Asia]]"
region: East Asia
status: idea
best_seasons: [spring, autumn]
tags: [destination, asia, japan, culture, temples]
created: 2026-06-20
source: daily-pick
---

# Kyoto, Japan

> Ancient imperial capital where a thousand temples and tea houses survive in a city that still feels like old Japan.

## Overview

Kyoto is a city in Japan.
`

// ─── Test harness ─────────────────────────────────────────────────────────────

let tempVaultDir: string
let tempConfigDir: string

beforeEach(() => {
  tempVaultDir = mkdtempSync(join(tmpdir(), 'dailydash-vault-test-'))
  tempConfigDir = mkdtempSync(join(tmpdir(), 'dailydash-config-test-'))
  process.env.DAILYDASH_CONFIG_DIR = tempConfigDir
  writeFileSync(
    join(tempConfigDir, 'config.json'),
    JSON.stringify({ vaultPath: tempVaultDir }),
    'utf-8',
  )
  vi.resetModules()
})

afterEach(() => {
  const configDir = process.env.DAILYDASH_CONFIG_DIR!
  delete process.env.DAILYDASH_CONFIG_DIR
  rmSync(tempVaultDir, { recursive: true, force: true })
  rmSync(configDir, { recursive: true, force: true })
  vi.resetModules()
})

// ─── TRV-01: Parse city, country, hook ────────────────────────────────────────

describe('TRV-01 — parses city, country, and hook from a real vault fixture', () => {
  it('parses city, country, and hook correctly', async () => {
    writeVaultFixture(tempVaultDir, {
      runStatusContent: 'last_run_utc: 2026-06-20T18:08:04Z\ndestination: Valletta, Malta\n',
      destNote: { name: 'Valletta, Malta', content: VALLETTA_NOTE },
    })

    const { destinationProvider } = await import('./destination.js')
    const data = await destinationProvider.fetch()

    expect(data).not.toBeNull()
    expect(data!.city).toBe('Valletta')
    expect(data!.country).toBe('Malta')
    expect(data!.hook).toBe(
      "The world's smallest EU capital packs six centuries of Baroque grandeur, crusader knights, and Caravaggio masterpieces into one golden-stone peninsula.",
    )
  })
})

// ─── TRV-02: imageAvailable ───────────────────────────────────────────────────

describe('TRV-02 — imageAvailable reflects file presence', () => {
  it('imageAvailable true when Attachments/<slug>-1.jpg exists', async () => {
    writeVaultFixture(tempVaultDir, {
      runStatusContent: 'destination: Valletta, Malta\n',
      destNote: { name: 'Valletta, Malta', content: VALLETTA_NOTE },
      imageSlug: 'valletta-malta',
    })

    const { destinationProvider } = await import('./destination.js')
    const data = await destinationProvider.fetch()

    expect(data).not.toBeNull()
    expect(data!.imageAvailable).toBe(true)
    expect(data!.slug).toBe('valletta-malta')
  })

  it('imageAvailable false when image absent', async () => {
    writeVaultFixture(tempVaultDir, {
      runStatusContent: 'destination: Valletta, Malta\n',
      destNote: { name: 'Valletta, Malta', content: VALLETTA_NOTE },
      // No imageSlug — no image file written
    })

    const { destinationProvider } = await import('./destination.js')
    const data = await destinationProvider.fetch()

    expect(data).not.toBeNull()
    expect(data!.imageAvailable).toBe(false)
  })
})

// ─── TRV-03: run-status drives resolution ─────────────────────────────────────

describe('TRV-03 — run-status destination field drives resolution', () => {
  it('run-status destination field drives resolution when present', async () => {
    writeVaultFixture(tempVaultDir, {
      runStatusContent: 'last_run_utc: 2026-06-20T18:08:04Z\ndestination: Valletta, Malta\n',
      destNote: { name: 'Valletta, Malta', content: VALLETTA_NOTE },
    })

    const { destinationProvider } = await import('./destination.js')
    const data = await destinationProvider.fetch()

    expect(data).not.toBeNull()
    expect(data!.city).toBe('Valletta')
  })

  it('daily picks fallback when run-status missing or has no destination field', async () => {
    writeVaultFixture(tempVaultDir, {
      dailyPicksContent: `---
title: Daily Picks
---

- 2026-06-20 — [[Kyoto, Japan]]
- 2026-06-20 — [[Cartagena, Colombia]]
`,
      destNote: { name: 'Kyoto, Japan', content: KYOTO_NOTE },
    })

    const { destinationProvider } = await import('./destination.js')
    const data = await destinationProvider.fetch()

    expect(data).not.toBeNull()
    expect(data!.city).toBe('Kyoto')
    expect(data!.country).toBe('Japan')
  })

  it('daily picks fallback ignores seed annotation after ]]', async () => {
    writeVaultFixture(tempVaultDir, {
      dailyPicksContent: `- 2026-06-20 — [[Kyoto, Japan]] *(seed example)*\n`,
      destNote: { name: 'Kyoto, Japan', content: KYOTO_NOTE },
    })

    const { destinationProvider } = await import('./destination.js')
    const data = await destinationProvider.fetch()

    expect(data).not.toBeNull()
    expect(data!.city).toBe('Kyoto')
  })
})

// ─── TRV-04: Empty state (no usable note) ─────────────────────────────────────

describe('TRV-04 — no usable note returns null without throwing', () => {
  it('empty vault (no run-status, no daily picks) → returns null', async () => {
    // No fixture written — vault dirs exist but no files
    mkdirSync(join(tempVaultDir, '_meta'), { recursive: true })
    mkdirSync(join(tempVaultDir, 'Maps'), { recursive: true })
    mkdirSync(join(tempVaultDir, 'Destinations'), { recursive: true })
    mkdirSync(join(tempVaultDir, 'Attachments'), { recursive: true })

    const { destinationProvider } = await import('./destination.js')
    const result = await destinationProvider.fetch()

    expect(result).toBeNull()
  })
})

// ─── TRV-05: Configurable vault path ─────────────────────────────────────────

describe('TRV-05 — configurable vault path is used', () => {
  it('config.json vaultPath points at temp vault; fixture only in temp vault → provider reads it', async () => {
    // The fixture is already written to tempVaultDir in beforeEach's config.json
    writeVaultFixture(tempVaultDir, {
      runStatusContent: 'destination: Valletta, Malta\n',
      destNote: { name: 'Valletta, Malta', content: VALLETTA_NOTE },
    })

    // Config already points to tempVaultDir (written in beforeEach)
    // The real vault default (~/Documents/ObsidianVault) is NOT used
    const { destinationProvider } = await import('./destination.js')
    const data = await destinationProvider.fetch()

    // If vaultPath override works, we get data from the temp vault
    // If it used the default path, the provider might get different data (or no data
    // if the default path doesn't have Valletta) — but we wrote only to tempVaultDir
    expect(data).not.toBeNull()
    expect(data!.city).toBe('Valletta')
  })
})
