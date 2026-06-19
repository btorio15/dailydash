---
phase: quick-260618-qws
plan: 01
subsystem: tooling / project-notes
tags: [todo-sync, launchd, anthropic, hash-gate, headless-cli]
requires:
  - server/config/loader.ts (loadConfig, loadSecrets, DAILYDASH_CONFIG_DIR resolution)
  - write-file-atomic (existing server dep)
provides:
  - server/tools/todo-sync.ts (headless sync CLI: config → gather → hash-gate → Claude → write)
  - server/tools/state.ts (per-project sha256 hash state)
  - scripts/install-todo-sync.sh + scripts/uninstall-todo-sync.sh (launchd LaunchAgent)
  - root `npm run todo-sync`
affects:
  - <projectDir>/.planning/TODO.md is now machine-maintained (Project Notes panel input)
tech-stack:
  added:
    - "@anthropic-ai/sdk ^0.105.0 (server dep)"
  patterns:
    - "Injectable synthesizer (Synthesizer type) so the full sync flow is testable without a live Claude call"
    - "sha256 hash-gate persisted at <configDir>/todo-sync-state.json to suppress redundant API calls"
    - "Marker-header machine-managed file with atomic write"
key-files:
  created:
    - server/tools/state.ts
    - server/tools/todo-sync.ts
    - server/tools/todo-sync.test.ts
    - server/tools/README-todo-sync.md
    - scripts/install-todo-sync.sh
    - scripts/uninstall-todo-sync.sh
  modified:
    - server/package.json
    - server/package-lock.json
    - package.json
decisions:
  - "@anthropic-ai/sdk pinned to ^0.105.0 (npm latest stable; newer than CLAUDE.md's 0.104.1)"
  - "Model id claude-haiku-4-5 (alias, no date suffix); request limited to model/max_tokens/system/messages — Haiku 4.5 rejects the effort param"
  - "runSync(opts) accepts an injectable synthesizer so degrade-path + hash-gate + write behavior is unit-tested without hitting the live API"
metrics:
  duration: ~12 min
  completed: 2026-06-18
  tasks: 4
  files: 9
---

# Quick 260618-qws: dailydash todo-sync tool Summary

A headless macOS-launchd-driven tool that auto-maintains each configured project's `.planning/TODO.md` from its planning docs via Claude Haiku synthesis, gated by a sha256 hash so the Anthropic API is only called when a project's inputs actually change.

## What was built

- **`server/tools/state.ts`** — per-project hash state at `<configDir>/todo-sync-state.json`. Exports `loadSyncState()` (degrades to `{}` on missing/invalid file, never throws), `saveSyncState()` (atomic via `write-file-atomic`), and `hashInputs()` (sha256 hex). Mirrors loader.ts's `DAILYDASH_CONFIG_DIR` resolution without importing the private function.
- **`server/tools/todo-sync.ts`** — headless CLI: `loadConfig()` + `loadSecrets()` → per-project gather (required STATE.md; optional ROADMAP.md + latest-phase PLAN.md) → `hashInputs` gate → Claude (`claude-haiku-4-5`) → atomic write of **only** `<projectDir>/.planning/TODO.md` with the do-not-edit marker header. Per-project try/catch isolation; one failure logs `error: <name>` and does not abort others or store that project's hash. CLI entry runs only when invoked directly. Prompt-injection hygiene: planning docs wrapped in `<planning-docs>` delimiters and the system prompt instructs the model to treat them as untrusted data (T-qws-01).
- **`scripts/install-todo-sync.sh` / `uninstall-todo-sync.sh`** — generate/load and unload/remove `com.dailydash.todosync.plist` (07:00 + 13:00 `StartCalendarInterval`, `WatchPaths` on config.json + each project's `.planning`, absolute node/tsx/script `ProgramArguments`, `RunAtLoad` false, log paths). Reads `projectDirs` via `node` JSON parse (no grep hand-parsing).
- **Root `npm run todo-sync`** + **`README-todo-sync.md`** documenting behavior, non-destructive output, hash-gate cost guard, config inputs, manual run, outcome table, and install/uninstall.

## Anthropic SDK note

Followed the authoritative claude-api guidance provided in the dispatch: `@anthropic-ai/sdk` installed at latest stable **0.105.0** (newer than CLAUDE.md's 0.104.1). Model id **`claude-haiku-4-5`** confirmed and used as-is (alias, no date suffix). Request is limited to `model`, `max_tokens`, `system`, `messages` — no `effort`/`thinking`/`temperature`. Text extracted by filtering `msg.content` for `type === 'text'` blocks and concatenating (not assuming `content[0].text`). Call is wrapped in the per-project try/catch.

## Verification results

Plan `<verification>` suite — all PASS:

| Check | Result |
| --- | --- |
| `cd server && npx tsc --noEmit -p tsconfig.json` | PASS (whole server typechecks) |
| `DAILYDASH_CONFIG_DIR=$(mktemp -d) npx tsx server/tools/todo-sync.ts` | PASS — logs `[todo-sync] no projects configured`, exit 0, no real TODO.md touched |
| `bash -n` on both shell scripts | PASS; neither executed during build |
| No root `<projectDir>/TODO.md` write path | PASS — only `join(projectDir, '.planning', 'TODO.md')` exists |

Per-task verify commands (Tasks 1–4) all passed. TDD tests: **6/6 pass** for todo-sync; full relevant suite (todo-sync + notes) **35/35 pass**, no regressions.

## TDD Gate Compliance

Task 2 followed RED → GREEN:
- RED: `ff9fbc2` `test(260618-qws): add failing tests…` (failed: `./todo-sync.js` unresolved)
- GREEN: `b9ae3a5` `feat(260618-qws): implement headless todo-sync CLI` (6/6 pass)
- REFACTOR: not needed (implementation clean on first GREEN).

## Build-safety constraints honored

- Installer NOT executed; nothing `launchctl load`-ed.
- No real project's TODO.md written — only the empty-temp-config-dir `no projects configured` smoke test was run.
- No live Claude API call made (tests inject a stub synthesizer).

## Deviations from Plan

**1. [Rule 3 - Blocking] Root node_modules absent in fresh worktree**
- **Found during:** Task 1 verify (`npx tsc` tried to fetch a bogus `tsc@2.0.4`)
- **Issue:** The worktree was reset to a base commit predating root `npm install`; neither `tsc` nor `tsx` were resolvable for the plan's verify commands.
- **Fix:** Ran `npm install` at the repo root (node_modules is gitignored — not committed). This made `npx tsc`/`npx tsx`/`npx vitest` work exactly as the plan's verify steps expect.
- **Files modified:** none committed (node_modules gitignored).

**2. [Note - Version] @anthropic-ai/sdk 0.105.0 instead of 0.104.1**
- npm latest stable is 0.105.0; per the plan's instruction to pick current latest over the CLAUDE.md pin. `^0.105.0` recorded in server/package.json.

## Deviations otherwise

None — plan executed as written.

## Self-Check: PASSED
- FOUND: server/tools/state.ts
- FOUND: server/tools/todo-sync.ts
- FOUND: server/tools/todo-sync.test.ts
- FOUND: server/tools/README-todo-sync.md
- FOUND: scripts/install-todo-sync.sh (executable)
- FOUND: scripts/uninstall-todo-sync.sh (executable)
- FOUND commit 9fe1b22 (Task 1)
- FOUND commit ff9fbc2 (Task 2 RED)
- FOUND commit b9ae3a5 (Task 2 GREEN)
- FOUND commit 00aa638 (Task 3)
- FOUND commit f614ba3 (Task 4)
