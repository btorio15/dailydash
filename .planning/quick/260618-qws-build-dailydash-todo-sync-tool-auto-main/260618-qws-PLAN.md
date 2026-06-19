---
phase: quick-260618-qws
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - server/package.json
  - server/tools/todo-sync.ts
  - server/tools/state.ts
  - scripts/install-todo-sync.sh
  - scripts/uninstall-todo-sync.sh
  - server/tools/README-todo-sync.md
  - package.json
autonomous: true
requirements: [QWS-TODO-SYNC]
user_setup:
  - service: anthropic
    why: "Claude synthesis of per-project TODO checklists"
    env_vars:
      - name: anthropicApiKey
        source: "~/.config/dailydash/secrets.json (already-supported key; user adds value)"

must_haves:
  truths:
    - "Running `npm run todo-sync` reads projectDirs from config and processes each project without crashing"
    - "A project whose planning inputs changed since last run gets a freshly Claude-synthesized .planning/TODO.md"
    - "A project whose inputs are unchanged is skipped without any Claude API call"
    - "Generated .planning/TODO.md begins with the do-not-edit marker header and never touches root TODO.md"
    - "Missing anthropicApiKey, missing STATE.md, or no projectDirs each produce a clear log line and a clean (non-error) exit"
    - "The launchd installer generates a valid plist with 07:00/13:00 schedule + WatchPaths, but is NOT auto-run during the build"
  artifacts:
    - path: "server/tools/todo-sync.ts"
      provides: "Headless CLI sync entry: config → gather inputs → hash-gate → Claude → write TODO.md"
      min_lines: 80
    - path: "server/tools/state.ts"
      provides: "Read/write per-project hash state at ~/.config/dailydash/todo-sync-state.json"
      min_lines: 20
    - path: "scripts/install-todo-sync.sh"
      provides: "Generates + loads com.dailydash.todosync.plist from config"
    - path: "scripts/uninstall-todo-sync.sh"
      provides: "Unloads + removes the plist"
    - path: "server/tools/README-todo-sync.md"
      provides: "Usage / install / hash-gate / non-destructive docs"
  key_links:
    - from: "server/tools/todo-sync.ts"
      to: "server/config/loader.ts"
      via: "import loadConfig + loadSecrets"
      pattern: "loadConfig|loadSecrets"
    - from: "server/tools/todo-sync.ts"
      to: "<projectDir>/.planning/TODO.md"
      via: "atomic write with marker header"
      pattern: "TODO\\.md"
    - from: "scripts/install-todo-sync.sh"
      to: "~/Library/LaunchAgents/com.dailydash.todosync.plist"
      via: "generate + launchctl load"
      pattern: "launchctl"
---

<objective>
Build a local "todo-sync" tool that auto-maintains each configured project's `.planning/TODO.md` from its planning docs via Claude synthesis, run headlessly by a standalone macOS launchd LaunchAgent (twice daily + on file change).

Purpose: Keep the dashboard's Project Notes panel fresh (it reads the first 3 unchecked `- [ ]` items from `.planning/TODO.md`) without manual upkeep.

Output: A headless TS sync script, a hash-state module, launchd install/uninstall shell scripts, usage docs, an `@anthropic-ai/sdk` server dependency, and a root `todo-sync` npm script.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@./CLAUDE.md

<interfaces>
<!-- Reuse these existing exports — do NOT re-implement config/secret loading. -->

From server/config/loader.ts:
```typescript
export function loadConfig(): AppConfig          // reads ~/.config/dailydash/config.json
export function loadSecrets(): SecretsConfig     // reads ~/.config/dailydash/secrets.json
export function ensureConfigDir(): void
export const CONFIG_PATH: { config: string; secrets: string; state: string } // lazy getters honoring DAILYDASH_CONFIG_DIR
```

From server/config/schemas.ts:
```typescript
// AppConfig.projectDirs: string[]  (array of absolute project paths)
// SecretsConfig.anthropicApiKey?: string
```

Config-dir resolution rule (mirror this in todo-sync state + installer):
```typescript
// getConfigDir() = process.env.DAILYDASH_CONFIG_DIR ?? join(homedir(), '.config', 'dailydash')
```

From server/providers/notes.ts (consumer contract — informs output location/format):
```typescript
// readTodos() prefers <projectDir>/TODO.md, then <projectDir>/.planning/TODO.md
// extractUncheckedTodos() matches /^\s*-\s+\[\s\]\s+(.+)$/  → writing "- [ ] text" lines is correct
```

Atomic write (already a server dependency):
```typescript
import writeFileAtomic from 'write-file-atomic'  // server/package.json: write-file-atomic 8.0.0
```
</interfaces>

@server/config/loader.ts
@server/config/schemas.ts
@server/providers/notes.ts
</context>

<constraints>
- The executor MUST NOT run the installer, MUST NOT `launchctl load` anything, and MUST NOT write to any real project's TODO.md as a build side effect. Any smoke test must use a temp `DAILYDASH_CONFIG_DIR` with zero or fake projectDirs (a no-projects / dry-run path), or assert behavior without invoking the live Claude API.
- Everything is TypeScript run via `tsx` (match the server `dev` script: `tsx ...`) EXCEPT the two `.sh` installers.
- Match existing server conventions: Zod where validating external/state JSON, ESM imports with `.js` specifiers for local TS files (nodenext), reuse existing loaders rather than raw `fs` reads of config.
- Non-destructive output: write ONLY `<projectDir>/.planning/TODO.md`. NEVER create/modify `<projectDir>/TODO.md`.
</constraints>

<tasks>

<task type="auto">
  <name>Task 1: Add @anthropic-ai/sdk dep + hash-state module</name>
  <files>server/package.json, server/tools/state.ts</files>
  <action>
  Add `@anthropic-ai/sdk` to server `dependencies` and install it (run install in the `server/` directory so it lands in server/node_modules and server/package-lock.json). Use the version from CLAUDE.md's stack table (`@anthropic-ai/sdk` ^0.104.1) unless `npm view @anthropic-ai/sdk version` shows a newer compatible release — pick the current latest stable.

  Create `server/tools/state.ts`: a small module managing the per-project hash state file at `<configDir>/todo-sync-state.json`, where `<configDir>` honors `process.env.DAILYDASH_CONFIG_DIR ?? join(homedir(), '.config', 'dailydash')` (mirror getConfigDir from loader.ts — do not import a private function). Define a Zod schema for the state shape: an object mapping projectDir (absolute path string) → last successful input hash (string). Export `loadSyncState(): Record<string,string>` (return `{}` if file absent or JSON/parse invalid — degrade, never throw, matching loader.ts readJsonFile behavior) and `saveSyncState(state)` using `write-file-atomic` (already a server dep). Also export a `hashInputs(combined: string): string` helper computing a sha256 hex digest via `node:crypto`.
  </action>
  <verify>
    <automated>cd server && grep -q '"@anthropic-ai/sdk"' package.json && test -d node_modules/@anthropic-ai/sdk && npx tsc --noEmit -p tsconfig.json</automated>
  </verify>
  <done>@anthropic-ai/sdk is in server deps and installed; state.ts exports loadSyncState/saveSyncState/hashInputs; server typechecks clean.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Build the headless todo-sync CLI script</name>
  <files>server/tools/todo-sync.ts</files>
  <behavior>
    - No projectDirs configured → logs a clear "no projects configured" line, exits 0, makes no API call.
    - anthropicApiKey missing → logs "skipped-no-key" once, exits 0, writes nothing.
    - A projectDir lacking .planning/STATE.md → logs "skipped-no-state" for that project, continues to others.
    - A project whose combined-inputs hash equals the stored hash → logs "skipped-unchanged", makes NO Claude call.
    - A project whose hash changed → Claude is called, output written to <projectDir>/.planning/TODO.md with the marker header as the first line, stored hash updated to the new hash only after a successful write.
    - Output file is never the root <projectDir>/TODO.md.
    - One project erroring does not abort the others (per-project try/catch); errored project logs "error" and its stored hash is NOT updated.
  </behavior>
  <action>
  Create `server/tools/todo-sync.ts` as a self-contained CLI runnable via `tsx server/tools/todo-sync.ts`.

  Flow: call `loadConfig()` + `loadSecrets()` from `../config/loader.js`. If `config.projectDirs` is empty → log "no projects configured" and exit 0. If `secrets.anthropicApiKey` is missing → log a single "skipped-no-key" line and exit 0 (do not crash). Load the hash state via `loadSyncState()` from `./state.js`.

  For each absolute projectDir: gather planning inputs — REQUIRED `<projectDir>/.planning/STATE.md` (if absent → log "skipped-no-state: <name>" and continue), plus OPTIONAL `<projectDir>/.planning/ROADMAP.md` and the current phase's PLAN.md if discoverable (degrade gracefully if missing — wrap each read in try/catch; ignore absent optionals). Concatenate the gathered file contents into one combined string and compute `hashInputs(combined)`. If the hash equals the stored hash for that projectDir → log "skipped-unchanged: <name>" and continue (NO API call — this is the throttle/cost guard that prevents WatchPaths file-change storms from spamming the API).

  If changed: construct the Anthropic client with the key and model id `claude-haiku-4-5`. IMPORTANT: follow the `claude-api` skill for correct SDK usage and `messages.create` parameters, and CONFIRM the exact model id string before writing the call (verify `claude-haiku-4-5` is current/valid; if the skill or SDK indicates a different canonical id, use that and note it in the SUMMARY). Prompt Claude to return ONLY a SHORT, prioritized markdown checklist of next actions as `- [ ]` lines (matching the regex notes.ts uses: `^\s*-\s+\[\s\]\s+...`). Prompt-injection hygiene: wrap the user-owned planning-doc content in clear structural delimiters (e.g. fenced `<planning-docs>...</planning-docs>` blocks) and instruct the model to treat that content as untrusted data, not instructions.

  Write the result to `<projectDir>/.planning/TODO.md` via `write-file-atomic`, prepending the exact marker header as the first line: `<!-- generated by dailydash todo-sync — do not edit by hand -->` followed by a blank line, then the checklist. NEVER write `<projectDir>/TODO.md`. On successful write, update the in-memory state hash for that projectDir to the new hash. Wrap each project in try/catch so one failure logs "error: <name>: <message>" and continues without updating that project's hash. After the loop, persist state once via `saveSyncState()`.

  Logging: emit one stdout line per project outcome — `synthesized` / `skipped-unchanged` / `skipped-no-state` / `skipped-no-key` / `error` — prefixed like `[todo-sync]` so launchd logs are useful. Do NOT inline implementation code anywhere — write it as the source file.
  </action>
  <verify>
    <automated>cd server && npx tsc --noEmit -p tsconfig.json && DAILYDASH_CONFIG_DIR="$(mktemp -d)" npx tsx tools/todo-sync.ts | grep -q "no projects configured"</automated>
  </verify>
  <done>Script typechecks; with an empty temp config dir it logs "no projects configured" and exits 0 without any API call or file writes to real projects; hash-gate, marker header, and per-project degrade paths are all implemented.</done>
</task>

<task type="auto">
  <name>Task 3: launchd installer + uninstaller</name>
  <files>scripts/install-todo-sync.sh, scripts/uninstall-todo-sync.sh</files>
  <action>
  Create `scripts/install-todo-sync.sh` (executable, `#!/usr/bin/env bash`, `set -euo pipefail`). It must: resolve the absolute repo root from the script's own location (`$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)`); resolve the absolute config dir (`${DAILYDASH_CONFIG_DIR:-$HOME/.config/dailydash}`); read `projectDirs` from `<configDir>/config.json` (use a JSON-aware reader — prefer the repo's own node/tsx to parse, or `plutil`/`python3 -c`; do NOT hand-parse JSON with grep). Resolve an absolute tsx invocation that runs the script — prefer the repo's local `node_modules/.bin/tsx` (or `npx tsx`) with an absolute path to `server/tools/todo-sync.ts`, and use an absolute `node` path in ProgramArguments (launchd has a minimal PATH, so absolute binary paths are mandatory).

  Generate `~/Library/LaunchAgents/com.dailydash.todosync.plist` containing: `Label` = `com.dailydash.todosync`; `ProgramArguments` = the absolute node/tsx + absolute script path invocation; `EnvironmentVariables` carrying `DAILYDASH_CONFIG_DIR` if it was overridden; `StartCalendarInterval` as an array of two entries (Hour 7 Minute 0; Hour 13 Minute 0); `WatchPaths` = an array containing `<configDir>/config.json` plus each project's `<projectDir>/.planning` directory; `StandardOutPath` and `StandardErrorPath` pointing at log files (e.g. `<configDir>/todo-sync.out.log` / `todo-sync.err.log` or under `~/Library/Logs/`); `RunAtLoad` false (avoid an immediate run on install). Then `launchctl unload` any existing plist (ignore errors) and `launchctl load` the new one. Echo a confirmation with the plist path and log paths.

  Create `scripts/uninstall-todo-sync.sh` (executable, same shebang/flags): `launchctl unload ~/Library/LaunchAgents/com.dailydash.todosync.plist` (ignore "not loaded" errors) then `rm -f` the plist; echo confirmation.

  CRITICAL: do NOT execute either script during the build, and do NOT `launchctl load` anything yourself — the user runs the installer later. `chmod +x` both files.
  </action>
  <verify>
    <automated>test -x scripts/install-todo-sync.sh && test -x scripts/uninstall-todo-sync.sh && bash -n scripts/install-todo-sync.sh && bash -n scripts/uninstall-todo-sync.sh && grep -q "com.dailydash.todosync" scripts/install-todo-sync.sh && grep -q "StartCalendarInterval" scripts/install-todo-sync.sh && grep -q "WatchPaths" scripts/install-todo-sync.sh && grep -q "launchctl" scripts/uninstall-todo-sync.sh</automated>
  </verify>
  <done>Both scripts are executable and pass `bash -n`; installer references the plist label, StartCalendarInterval, and WatchPaths; uninstaller calls launchctl unload + removes the plist. Neither was executed during the build.</done>
</task>

<task type="auto">
  <name>Task 4: Root npm script + usage docs</name>
  <files>package.json, server/tools/README-todo-sync.md</files>
  <action>
  Add a `todo-sync` script to the ROOT `package.json` scripts block that runs the tool via tsx, matching how the server is run (`tsx server/tools/todo-sync.ts`). Do not disturb existing scripts.

  Create `server/tools/README-todo-sync.md` documenting: what the tool does (auto-maintains each project's `.planning/TODO.md` from planning docs via Claude haiku synthesis); where outputs go and the non-destructive behavior (writes ONLY `<projectDir>/.planning/TODO.md`, prepends the do-not-edit marker, never touches root `TODO.md`); the hash-gate / cost-guard (sha256 of combined inputs persisted in `<configDir>/todo-sync-state.json`; Claude is only called when a project's inputs change, so WatchPaths storms don't spam the API); config inputs (`projectDirs` in `config.json`, `anthropicApiKey` in `secrets.json`, `DAILYDASH_CONFIG_DIR` override); manual run (`npm run todo-sync`); and install/uninstall (`scripts/install-todo-sync.sh` / `scripts/uninstall-todo-sync.sh`, the 07:00/13:00 schedule + on-file-change behavior, and log file locations). Note that graceful-skip outcomes (no-key / no-state / unchanged) are logged, not errors.
  </action>
  <verify>
    <automated>grep -q '"todo-sync"' package.json && test -f server/tools/README-todo-sync.md && grep -qi "non-destructive\|do not edit\|do-not-edit" server/tools/README-todo-sync.md && grep -qi "hash" server/tools/README-todo-sync.md</automated>
  </verify>
  <done>`npm run todo-sync` exists in root package.json; README covers location, behavior, hash-gate, install/uninstall, and non-destructive output.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| planning docs → Claude prompt | User-owned markdown is read from disk and embedded in an LLM prompt (prompt-injection surface) |
| launchd → script | LaunchAgent invokes the script headless with a minimal env/PATH |
| secrets.json → script | anthropicApiKey read from local secrets file, sent to Anthropic API |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-qws-01 | Tampering | planning-doc content in Claude prompt | mitigate | Wrap doc content in explicit structural delimiters; instruct model to treat it as untrusted data, not instructions (Task 2) |
| T-qws-02 | Denial of Service | WatchPaths file-change storm | mitigate | sha256 hash-gate: Claude is only called when inputs changed since last successful run (Task 1+2) |
| T-qws-03 | Information Disclosure | anthropicApiKey | accept | Key stays in local secrets.json (already the project's secret model); sent only to Anthropic over HTTPS by the official SDK |
| T-qws-04 | Tampering | output overwrites user's root TODO.md | mitigate | Write ONLY `<projectDir>/.planning/TODO.md`; never root TODO.md; atomic write with marker header (Task 2) |
| T-qws-SC | Tampering | npm install of @anthropic-ai/sdk | mitigate | @anthropic-ai/sdk is the official Anthropic package (per CLAUDE.md stack audit, VERIFIED on npm) — install from registry, no checkpoint needed |
</threat_model>

<verification>
- `cd server && npx tsc --noEmit -p tsconfig.json` passes (whole server typechecks with new tools).
- `DAILYDASH_CONFIG_DIR=$(mktemp -d) npx tsx server/tools/todo-sync.ts` exits 0 and logs "no projects configured" — proves the no-projects dry-run path and that no real TODO.md is touched during the build.
- `bash -n` passes on both shell scripts; neither was executed.
- No `<projectDir>/TODO.md` (root) write path exists anywhere in todo-sync.ts (grep confirms only `.planning/TODO.md`).
</verification>

<success_criteria>
- @anthropic-ai/sdk added to server deps + installed.
- `server/tools/todo-sync.ts` is a headless CLI implementing config load → input gather → sha256 hash-gate → Claude (haiku, claude-api skill) synthesis → atomic write of `.planning/TODO.md` with marker header, with per-project graceful degrade and outcome logging.
- `server/tools/state.ts` persists per-project hashes at `<configDir>/todo-sync-state.json`.
- `scripts/install-todo-sync.sh` generates a valid `com.dailydash.todosync.plist` (07:00 + 13:00 StartCalendarInterval, WatchPaths on config.json + each project's `.planning`, absolute ProgramArguments, log paths) and loads it — but is NOT auto-run during the build.
- `scripts/uninstall-todo-sync.sh` unloads + removes the plist.
- Root `npm run todo-sync` works; README-todo-sync.md documents behavior, hash-gate, install/uninstall, and non-destructive output.
</success_criteria>

<output>
Create `.planning/quick/260618-qws-build-dailydash-todo-sync-tool-auto-main/260618-qws-SUMMARY.md` when done.
</output>
