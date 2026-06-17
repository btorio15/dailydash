---
phase: 03-filesystem-panels
reviewed: 2026-06-17T00:00:00Z
depth: standard
files_reviewed: 16
files_reviewed_list:
  - server/providers/agents.ts
  - server/providers/agents.test.ts
  - server/providers/notes.ts
  - server/providers/notes.test.ts
  - server/routes/agents.ts
  - server/routes/agents.test.ts
  - server/routes/notes.ts
  - server/routes/notes.test.ts
  - server/app.ts
  - client/src/lib/api.ts
  - client/src/components/panels/AgentsPanel.tsx
  - client/src/components/panels/AgentsPanel.test.tsx
  - client/src/components/panels/ProjectNotesPanel.tsx
  - client/src/components/panels/ProjectNotesPanel.test.tsx
  - client/src/components/layout/DashboardGrid.tsx
findings:
  critical: 1
  warning: 6
  info: 4
  total: 11
status: resolved
resolved_at: 2026-06-17 (all 7 findings fixed; re-review clean — see 03-REVIEW-PASS2.md)
---

# Phase 3: Code Review Report

**Reviewed:** 2026-06-17
**Depth:** standard
**Files Reviewed:** 16 (15 source + 1 supporting context file `config/loader.ts`)
**Status:** issues_found

## Summary

Phase 3 adds the AGENTS and NOTES filesystem panels: two providers that read
`~/.claude/jobs/` and configured project dirs, two Hono routes that wrap them in
the `PanelResponse` envelope, two React panels, and the client query hooks. The
degrade-don't-crash discipline is genuinely good — per-job and per-project
try/catch, `safeParse` everywhere, malformed-JSON tolerance, and the
noon-UTC normalization for `last_activity` are all correctly implemented and
well tested.

However, the path-traversal guard in `agents.ts` has a correctness bug that
makes it both ineffective as a security control and capable of silently dropping
all jobs under a realistic configuration (relative `DAILYDASH_JOBS_DIR`). The
NOTES provider's `projectDirs` are read straight from config and handed to
`readFileSync` with no containment check at all, despite the file-level claims
about path-traversal mitigation. Several warnings concern parser edge cases
(milestone sentinel only stripped from the flat block, `last_activity`
whitespace handling, `phase` regex matching indented lines) and a real
`formatDuration` negative-elapsed display bug in the AGENTS panel.

## Critical Issues

### CR-01: Path-traversal guard in agents provider is broken (ineffective + can drop all jobs)

**File:** `server/providers/agents.ts:116`
**Issue:** The guard compares an absolute path against a possibly-unresolved base:

```ts
if (!resolve(statePath).startsWith(JOBS_DIR + sep)) {
  continue
}
```

`JOBS_DIR` is `process.env.DAILYDASH_JOBS_DIR ?? join(homedir(), '.claude', 'jobs')`
(line 81). The left side is run through `resolve()`; the right side is **not**.
Two concrete failure modes:

1. **Silent total failure.** If `DAILYDASH_JOBS_DIR` is set to a relative path
   (e.g. `./jobs` or `jobs`), `resolve(statePath)` returns an absolute path that
   can never `startsWith` the relative `JOBS_DIR + sep`. Every job is skipped and
   the panel shows "No active jobs" with no error — a data-loss-equivalent silent
   failure. The tests never hit this because they always use an absolute
   `mkdtempSync` path.
2. **Guard is not actually a traversal control.** `statePath` is built from
   `join(JOBS_DIR, id, 'state.json')` where `id` is a `readdirSync` directory
   entry. `readdirSync` returns bare entry names (never `..`), and even if it
   did, the comparison is a raw string `startsWith` against an unnormalized base,
   so it does not robustly establish containment. The comment calls this
   "defense-in-depth," but as written it defends nothing and risks breaking the
   happy path.

**Fix:** Resolve the base once and compare resolved-to-resolved:

```ts
const JOBS_DIR = resolve(
  process.env.DAILYDASH_JOBS_DIR ?? join(homedir(), '.claude', 'jobs'),
)
// ...
const resolved = resolve(statePath)
if (resolved !== join(JOBS_DIR, id, 'state.json') &&
    !resolved.startsWith(JOBS_DIR + sep)) {
  continue
}
```

Resolving `JOBS_DIR` up front also fixes the relative-path silent-drop bug.

## Warnings

### WR-01: NOTES provider reads arbitrary `projectDirs` with no containment check

**File:** `server/providers/notes.ts:147-174`, `209-220`
**Issue:** `readProject` takes each `projectDir` from `config.projectDirs` and
passes it directly into `join(projectDir, '.planning', 'STATE.md')` /
`readTodos(projectDir)` → `readFileSync`. The `AppConfigSchema` (`config/schemas.ts:14`)
validates `projectDirs` only as `z.array(z.string())` — no path validation, no
absolute-path requirement, no containment. The agents provider added a (broken)
traversal guard; the notes provider has none, even though its file headers and
`loader.ts:13` claim path-traversal is a tracked concern (T-01-05). For a
local single-user tool the practical risk is lower (config is local), but the
asymmetry is a real gap: a malformed or hand-edited config can make the panel
read `STATE.md`/`TODO.md` from anywhere on disk, and a relative `projectDir`
resolves against `process.cwd()` rather than a stable base, producing confusing
results.
**Fix:** Validate `projectDirs` entries (require absolute paths, e.g.
`z.array(z.string().refine(p => isAbsolute(p)))` in the schema) and/or normalize
with `resolve()` in `readProject`. At minimum document that traversal is
intentionally unguarded here and why, so the claim and the code agree.

### WR-02: `formatDuration` renders negative elapsed for running jobs with future/clock-skewed `createdAt`

**File:** `client/src/components/panels/AgentsPanel.tsx:114-118`
**Issue:**

```ts
if (isRunning && job.createdAt) {
  const elapsedSec = (Date.now() - new Date(job.createdAt).getTime()) / 1000
  elapsed = formatDuration(elapsedSec)
}
```

There is no guard for `elapsedSec < 0`. If `createdAt` is in the future (clock
skew between the writing daemon and the browser, or a bad value), `formatDuration`
returns `"-0 min"` / `"-1 min"` etc. (`Math.round` of a negative). Also, if
`new Date(job.createdAt)` is invalid, `getTime()` is `NaN`, `elapsedSec` is `NaN`,
and `formatDuration` returns `"NaN min"` which is then rendered to the user
(the `isRunning && elapsed` check at line 221 only tests truthiness, and the
string `"NaN min"` is truthy).
**Fix:** Clamp and validate before formatting:

```ts
const ms = Date.now() - new Date(job.createdAt).getTime()
if (Number.isFinite(ms) && ms >= 0) {
  elapsed = formatDuration(ms / 1000)
}
```

### WR-03: milestone sentinel is only stripped in the flat-key block, not the nested `progress`/top-level `milestone:` block

**File:** `server/providers/notes.ts:55-79`
**Issue:** `parseStateMd` skips any indented line (`line.startsWith(' ')`) so it
only ever reads top-level flat keys. The real STATE.md format (see the test
fixture `SAMPLE_STATE_MD`) has both `milestone: v1.0` and
`milestone_name: milestone` at the top level. The code keys specifically on
`milestone_name` and correctly strips the `'milestone'` sentinel — good — but
the sentinel check is an exact string match (`val !== 'milestone'`). If the
daemon ever writes the sentinel with surrounding whitespace or a different case
(`Milestone`, `milestone `), it would leak through. Minor, but the value has
already been `.trim()`-ed at line 64 so trailing space is handled; case is not.
More importantly, there is no handling for the documented possibility that
`milestone_name` is absent but `milestone:` carries the human name — the panel
will show no milestone in that case. Confirm the contract.
**Fix:** Lowercase-compare the sentinel and document which key is authoritative:
`if (val && val.toLowerCase() !== 'milestone')`.

### WR-04: `phase` regex matches `completed_phases:` anywhere in the frontmatter, including non-progress contexts

**File:** `server/providers/notes.ts:83-86`
**Issue:**

```ts
const phaseMatch = frontmatter.match(/completed_phases:\s*(\d+)/)
```

This runs against the entire frontmatter string (not constrained to the
`progress:` block) and takes the **first** match. If a future STATE.md format
has more than one `completed_phases` key (e.g. per-milestone progress blocks) or
a commented/duplicated value, the wrong number is used and the phase silently
becomes incorrect (off-by-one or worse). The line-scan loop above deliberately
skips the `progress:` block, then this regex reaches back into it via a global
string match — the two parsing strategies are inconsistent.
**Fix:** Anchor the match to the `progress:` block, or scan for the indented
`completed_phases` line within the progress section explicitly, and treat
multiple matches as ambiguous (use null) rather than silently taking the first.

### WR-05: `last_activity` accepts arbitrary non-date-only strings and stores them unvalidated

**File:** `server/providers/notes.ts:92-105`
**Issue:** The normalization only special-cases the exact `YYYY-MM-DD` shape.
For anything else it does `new Date(val)` and keeps the original string if it
parses. `new Date()` is extremely lenient (e.g. `new Date('2026')`,
`new Date('Jun 2026')` both parse), so a malformed `last_activity` like
`2026-13-99` returns `Invalid Date` → null (good), but partial/ambiguous values
like `2026-06` are stored as the raw string `"2026-06"` and shipped to the
client, where `formatLastUpdated` will compute a relative time off a
locale/timezone-dependent parse of a partial date. The stored value is also not
guaranteed to be ISO 8601 despite the type comment on line 14 claiming
`"YYYY-MM-DDT12:00:00.000Z" or null`.
**Fix:** After the date-only branch, when a non-date-only value parses, normalize
to canonical ISO via `parsed.toISOString()` so the contract (`last_activity` is
always full ISO or null) actually holds:

```ts
const parsed = new Date(val)
result.last_activity = Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
```

### WR-06: TanStack Query `refetchInterval` 60s with `staleTime` 55s causes background polling to keep panels visibly fetching

**File:** `client/src/lib/api.ts:192-199`, `253-260`
**Issue:** Both `useAgents` and `useNotes` use `refetchInterval: 60_000` with
`staleTime: 55_000`. The CLAUDE.md/comment rationale for that pairing is the
UptimeRobot rate-limit + backend cache (`useUptime`), but the agents/notes
providers explicitly have **no cache** (`getOrFetch` ignores `maxAgeMs`, D-12)
and hit the local filesystem. Copying the uptime tuning here is cargo-culted:
there is no rate limit to protect, and the 5-second gap between `staleTime`
expiry and the next interval is meaningless for a no-cache local read. Not a
correctness bug, but it couples three panels to one panel's constraints and will
mislead future maintainers. Worth confirming the interval matches the UI-SPEC
intent for these panels (D-11 is cited but the values are the uptime values).
**Fix:** Either justify the shared interval in a comment that acknowledges
there is no backend cache for these two, or pick an interval driven by the
actual UX need (filesystem reads are cheap; a longer interval reduces churn).

## Info

### IN-01: `configured: true` literal type forces a constant that conveys no information

**File:** `server/providers/agents.ts:23`, `client/src/lib/api.ts:161`
**Issue:** `AgentsData.configured` is typed and always set to the literal `true`.
It exists only to mirror the uptime envelope's `configured` flag, but for a
filesystem panel it can never be false, so consumers can't branch on it
meaningfully. It is dead signal.
**Fix:** Drop the field, or if envelope symmetry is desired, document that it is
intentionally always-true for filesystem panels.

### IN-02: `aria-hidden={false}` on SectionLabel is a no-op

**File:** `client/src/components/panels/AgentsPanel.tsx:80`
**Issue:** `aria-hidden={false}` is the default and adds nothing; it reads as if
something was intended (e.g. toggling) but it is static. Minor clutter.
**Fix:** Remove the attribute.

### IN-03: TODO list uses array index as React key

**File:** `client/src/components/panels/ProjectNotesPanel.tsx:115-116`
**Issue:** `project.todos.map((todo, i) => <li key={i}>`. Index keys are fine for
a static, never-reordered list, but the todos can change between polls (text
shifts as items are checked off), which can cause React to mis-associate rows.
Low impact for plain text, noted for consistency with the rest of the codebase
which keys on stable ids elsewhere (`key={job.id}`, `key={project.projectDir}`).
**Fix:** Key on the todo text (`key={todo}`) since the first-3 unchecked items
are expected to be unique lines.

### IN-04: `@ts-expect-error` to pass a `data-*` prop is brittle

**File:** `client/src/components/layout/DashboardGrid.tsx:97-98`
**Issue:** `// @ts-expect-error motion.div accepts data-* props` suppresses a real
type. If a future framer-motion or React types update starts accepting `data-*`
(it generally does via `HTMLAttributes`), `@ts-expect-error` will itself become
an error ("unused ts-expect-error"). It also masks any other type error on that
JSX element.
**Fix:** Type the prop properly (cast the props object or extend the wrapper's
prop type) rather than blanket-suppressing the whole element.

---

## Narrative Findings (AI reviewer)

All findings above are narrative findings from direct code review. No
`<structural_findings>` block was provided with this review, so there is no
structural substrate section. Spot-checks confirmed the positives the
implementation claims:

- `safeParse` is used everywhere in the agents provider (never `.parse()`); the
  per-job degrade loop correctly produces `unreadable` records for missing
  state.json, malformed JSON, and Zod failures (agents.ts:121-165).
- `pins.json` is filtered out of the job list via `d.isDirectory()` (agents.ts:101)
  and malformed/missing pins degrade to no-pins (agents.ts:86-95).
- The 24h recency filter is applied only to non-pinned terminal jobs and the
  pinned-first ordering is preserved from pins.json order (agents.ts:188-223) —
  matches the AG-02 tests.
- The noon-UTC normalization for date-only `last_activity` is correct and tested
  (notes.ts:92-96); CSS-var-only theming holds in both panels (no hex literals
  found); job/intent/status text is rendered as escaped React children (no
  `dangerouslySetInnerHTML`).

---

_Reviewed: 2026-06-17_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
