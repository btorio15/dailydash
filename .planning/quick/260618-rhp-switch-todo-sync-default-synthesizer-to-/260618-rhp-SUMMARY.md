---
phase: quick-260618-rhp
plan: 01
subsystem: todo-sync
tags: [synthesizer, claude-code, config, launchd, security]
requires:
  - server/config/loader.ts (loadConfig/loadSecrets)
  - "@anthropic-ai/sdk (retained API path)"
  - node:child_process spawn
provides:
  - "AppConfigSchema.todoSync (synthesizer + model)"
  - "makeClaudeCodeSynthesizer + injectable ClaudeExec seam"
  - "NoClaudeBinaryError → skipped-no-claude graceful degrade"
  - "installer plist with DAILYDASH_CLAUDE_BIN, no Anthropic API key"
affects:
  - server/tools/todo-sync.ts
  - server/config/schemas.ts
  - scripts/install-todo-sync.sh
tech-stack:
  added: []
  patterns:
    - "Injectable exec seam (ClaudeExec) so tests never spawn a real process"
    - "Zod v4 .prefault({}) to apply inner field defaults on an absent key"
    - "Untrusted prompt via STDIN + delimiters, API key stripped from child env"
key-files:
  created: []
  modified:
    - server/config/schemas.ts
    - server/tools/todo-sync.ts
    - server/config/schemas.test.ts
    - server/tools/todo-sync.test.ts
    - scripts/install-todo-sync.sh
    - server/tools/README-todo-sync.md
decisions:
  - "D-01: todoSync defaults to { synthesizer: 'claude-code', model: 'haiku' } via Zod .prefault({})"
  - "D-02: @anthropic-ai/sdk path retained behind synthesizer:'api' opt-in; never removed"
  - "D-03: default claude-code path never reads/requires the Anthropic API key; child env strips ANTHROPIC_API_KEY"
metrics:
  duration: ~22m
  completed: 2026-06-18
---

# Quick 260618-rhp: Switch todo-sync Default Synthesizer to Claude Code Summary

Switched todo-sync's default synthesizer to headless `claude -p` (Max OAuth, no Anthropic API billing) via an injectable exec seam, keeping the existing `@anthropic-ai/sdk` path behind an explicit `todoSync.synthesizer:"api"` opt-in.

## What Was Built

**Task 1 (`635a31c`)** — Config schema + claude-code synthesizer:
- `AppConfigSchema.todoSync`: `synthesizer: z.enum(["claude-code","api"]).default("claude-code")` + `model: z.string().min(1).default("haiku")`, wrapped with `.prefault({})` (Zod v4) so an absent `todoSync` key resolves to `{ synthesizer: "claude-code", model: "haiku" }`.
- `makeClaudeCodeSynthesizer(model, exec?)`: spawns `claude -p --model <model> --output-format text --append-system-prompt <system>`, passes the combined planning doc via **STDIN** (never argv), and constructs the child env as `process.env` minus `ANTHROPIC_API_KEY`.
- `ClaudeExec` type + `defaultClaudeExec` (real spawn impl): rejects with `NoClaudeBinaryError` on ENOENT, rejects on non-zero exit.
- `runSync` selection order: `opts.synthesize` override > `synthesizer==="api"` (requires key, else `skipped-no-key`) > default claude-code (key never read). The per-project catch maps `NoClaudeBinaryError` to `skipped-no-claude` and continues — never falls back to the API path.
- Shared `BASE_SYSTEM_PROMPT` / `buildUserPayload` between both paths; the claude-code system prompt appends "Do not use any tools."

**Task 2 (`4678d34`)** — Tests (all via a fake `claudeExec`, no real claude/API call):
- default config → claude-code selected, writes TODO.md, API key never required, asserts CLI args, STDIN-only doc payload, `ANTHROPIC_API_KEY` stripped from child env.
- missing binary → `skipped-no-claude`, exit 0, no TODO.md, no API fallback.
- non-zero exit → `error` + hash not stored (retries next run, proven by a second call).
- `synthesizer:"api"` + missing key → `skipped-no-key`, claude-code exec never invoked.
- Reworked the existing `skipped-no-key` test to use the API opt-in (the default change made it select claude-code).

**Task 3 (`57479d1`)** — Installer + README:
- `install-todo-sync.sh` resolves the absolute `claude` path (`command -v`; errors + exit 1 if absent), always emits the `EnvironmentVariables` dict with `DAILYDASH_CLAUDE_BIN`, conditionally includes `DAILYDASH_CONFIG_DIR`, never sets the Anthropic API-key env var, and echoes the resolved bin. Generated plist validated well-formed via `plutil -lint` (both with/without config dir).
- README documents claude-code as the DEFAULT (Max OAuth, no API billing, consumes Max limits, requires Claude Code login), the `todoSync.synthesizer`/`todoSync.model` keys, the API opt-in steps, and adds `skipped-no-claude` to the outcome table (clarifying `skipped-no-key` is api-only).

## Verification Results

All four plan verification commands pass:

1. `cd server && npx tsc --noEmit -p tsconfig.json` — **clean** (no errors).
2. `npx vitest run server/tools/todo-sync.test.ts` — **10/10 pass** (6 existing reworked/kept + 4 new); no real claude/API call. (Schema tests: 14/14 pass.)
3. `DAILYDASH_CONFIG_DIR=$(mktemp -d) npx tsx server/tools/todo-sync.ts` — logs `[todo-sync] no projects configured`, **exit 0**.
4. `bash -n scripts/install-todo-sync.sh` clean; `grep` confirms `DAILYDASH_CLAUDE_BIN` **present** and `ANTHROPIC_API_KEY` **fully absent** (incl. comments); `skipped-no-claude` present in README. Generated plist additionally validated with `plutil -lint` (OK) + key extraction.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Zod v4 `.default({})` does not apply inner field defaults**
- **Found during:** Task 1 (tsc error TS2769 on `schemas.ts`).
- **Issue:** Installed `zod` is v4.4.3. In Zod v4, `.default({})` on an object short-circuits inner `.default(...)` calls and is type-rejected because `{}` doesn't satisfy the resolved output type.
- **Fix:** Used `.prefault({})` instead, which feeds `{}` through the object parse so the inner field defaults apply — yielding `{ synthesizer: "claude-code", model: "haiku" }` for an absent key (D-01 behavior intact). Documented inline.
- **Files modified:** server/config/schemas.ts
- **Commit:** 635a31c

**2. [Rule 3 - Blocking] Installer comments contained the literal `ANTHROPIC_API_KEY`**
- **Found during:** Task 3 (the `! grep -q 'ANTHROPIC_API_KEY'` verify gate failed because my explanatory comments used the literal string).
- **Issue:** The plan's verify requires the string to be entirely absent from the file, not just absent from the plist body.
- **Fix:** Reworded the comments to "the Anthropic API-key env var" so intent is preserved with zero literal occurrences.
- **Files modified:** scripts/install-todo-sync.sh
- **Commit:** 57479d1

### Test-suite change driven by the default switch
- The existing `skipped-no-key` test asserted the OLD default-API behavior. After switching the default to claude-code, that test's default config now selects claude-code. Per Task 2's explicit behavior ("synthesizer:'api' + missing key → skipped-no-key"), the test was reworked to use the API opt-in and additionally proves the claude-code exec is never called. (This is expected/required by the plan, not an unplanned deviation.)

## Environment Setup Note (not committed)

This worktree had no `node_modules` (gitignored, absent in a fresh worktree). Root and `server/` lockfiles were **byte-identical** to the already-installed sibling worktree, so dependencies were installed via `npm ci --offline` (root + `server/`) from the warm npm cache — no network fetch, no new package resolution, no slopsquat surface. `better-sqlite3` was rebuilt for this path automatically by the offline install. No dependency changes were made to any committed file.

## Known Stubs

None. All synthesizer logic is fully wired; the only graceful "empty" outputs are intentional degrade paths (`skipped-no-claude`, `skipped-no-key`, `skipped-no-state`, `skipped-unchanged`) documented in the README outcome table.

## Threat Flags

None. The change tightens the existing trust boundaries from the plan's threat model (T-rhp-01 child-env API-key strip + plist exclusion, T-rhp-02 STDIN-delimited untrusted doc, T-rhp-03 argv avoidance, T-rhp-04 graceful degrade) — no new security surface introduced.

## Self-Check: PASSED

- server/config/schemas.ts — FOUND (todoSync block)
- server/tools/todo-sync.ts — FOUND (makeClaudeCodeSynthesizer, ClaudeExec, NoClaudeBinaryError)
- server/config/schemas.test.ts — FOUND (todoSync tests)
- server/tools/todo-sync.test.ts — FOUND (claude-code tests)
- scripts/install-todo-sync.sh — FOUND (DAILYDASH_CLAUDE_BIN, no ANTHROPIC_API_KEY)
- server/tools/README-todo-sync.md — FOUND (skipped-no-claude)
- Commit 635a31c — FOUND
- Commit 4678d34 — FOUND
- Commit 57479d1 — FOUND
