---
phase: 03-filesystem-panels
plan: "02"
subsystem: server/providers
tags: [notes-provider, filesystem, tdd, backend]
dependency_graph:
  requires:
    - server/providers/types.ts (PanelProvider<TData> contract)
    - server/config/loader.ts (loadConfig, projectDirs)
  provides:
    - server/providers/notes.ts (NotesProvider, NoteProject, NotesData, notesProvider)
    - server/providers/notes.test.ts (NT-01/NT-02 unit coverage)
  affects:
    - server/routes/notes.ts (plan 03-04 — will import notesProvider)
    - client/src/lib/api.ts (plan 03-04 — NoteProject/NotesData type mirrors)
tech_stack:
  added: []
  patterns:
    - hand-rolled frontmatter regex parser (no gray-matter/js-yaml)
    - PanelProvider<NotesData> singleton pattern (mirrors uptime.ts)
    - D-08 fallback: TODO.md → .planning/TODO.md
    - Pitfall 3: milestone_name sentinel guard
    - Pitfall 4: YYYY-MM-DD → T12:00:00.000Z noon-UTC normalization
    - D-10: per-project try/catch degrade
    - D-12: no cache, getOrFetch calls fetch() unconditionally
key_files:
  created:
    - server/providers/notes.ts
    - server/providers/notes.test.ts
  modified: []
decisions:
  - stateAvailable semantics: true when STATE.md exists AND parseStateMd returned at least one non-null field (status, phase, or last_activity); handles the edge case of an empty-frontmatter file
  - todosAvailable semantics: true when any TODO file existed at either path (even if all items were checked); todosAvailable=false means no file existed
  - readTodos returns { todos, found } struct instead of just todos[] so the provider can set todosAvailable correctly
metrics:
  duration_minutes: 3
  completed_date: "2026-06-17"
  tasks: 2
  files_created: 2
  files_modified: 0
---

# Phase 03 Plan 02: NotesProvider Implementation Summary

**One-liner:** Hand-rolled STATE.md frontmatter parser + unchecked TODO extractor implementing `PanelProvider<NotesData>` with per-project graceful degrade, sentinel/TZ handling, and D-08 fallback chain.

## What Was Built

`server/providers/notes.ts` implements the `NotesProvider` class and exports `NoteProject`, `NotesData`, and the `notesProvider` singleton. The provider reads each configured `projectDir`, parses `.planning/STATE.md` using a hand-rolled regex extractor (zero new dependencies), and returns the first 3 unchecked TODO items from `TODO.md` or `.planning/TODO.md`. Missing files degrade gracefully per project without dropping the block.

`server/providers/notes.test.ts` provides 23 unit tests covering NT-01 and NT-02 requirements with a `DAILYDASH_CONFIG_DIR` temp-override harness and a `writeFixtureProject` helper that creates minimal fixture project trees.

## Tasks Completed

| # | Task | Commit | Result |
|---|------|--------|--------|
| 1 | Wave 0 — NotesProvider unit tests (RED) | 1a00144 | 23 tests fail with module-not-found |
| 2 | NotesProvider implementation (GREEN) | 0f41199 | 23 tests pass, 125 total suite passes |

## Key Functions

- `parseStateMd(content)` — regex-based frontmatter extractor; handles sentinel guard (Pitfall 3), noon-UTC normalization (Pitfall 4), `completed_phases + 1` → phase
- `extractUncheckedTodos(content, limit)` — `^\s*-\s+\[\s\]\s+(.+)$` line scan, stops at limit
- `readTodos(projectDir, limit)` — tries `TODO.md` then `.planning/TODO.md`; returns `{ todos, found }` for `todosAvailable` flag
- `NotesProvider.fetch()` — per-project try/catch; each bad project degrades to null fields, never throws

## Deviations from Plan

None — plan executed exactly as written.

## Threat Surface Scan

No new threat surface introduced. The provider reads only from `projectDirs` in the server's own config (not from HTTP request input). Per-project `try/catch` satisfies T-03-06 mitigation. Only the typed `NoteProject` fields are emitted — raw file content never reaches the browser (T-03-07).

## Known Stubs

None. The `NotesProvider` is fully functional for the data it is expected to provide.

## TDD Gate Compliance

- RED gate: commit `1a00144` — `test(03-02)` prefix, 23 tests fail only with module-not-found
- GREEN gate: commit `0f41199` — `feat(03-02)` prefix, all 23 tests pass
- REFACTOR: Not needed — implementation is already clean

## Self-Check: PASSED
