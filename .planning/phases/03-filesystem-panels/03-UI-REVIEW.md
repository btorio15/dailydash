# Phase 3 — UI Review

**Audited:** 2026-06-17
**Baseline:** `.planning/phases/03-filesystem-panels/03-UI-SPEC.md` (approved 2026-06-16)
**Screenshots:** Captured (Playwright MCP UAT — `.playwright-mcp/sc1-agents.png`, `sc2-unreadable.png`, `sc3-notes-status.png`, `sc4-notes-todos.png`)

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | Status line bleeds "Updated" prefix into status text; `formatDuration` uses long-form "min" not compact "m" under 60 min |
| 2. Visuals | 3/4 | Row hover state declared but never fires — inline styles cannot trigger `:hover` pseudo-class; spec mandates accent background on hover |
| 3. Color | 4/4 | Full CSS-variable token discipline; no hex; color-mix badge backgrounds match spec exactly |
| 4. Typography | 4/4 | Only `--text-label` and `--text-body` tokens used; weight 400/600 pair matches spec; no Tailwind class overrides |
| 5. Spacing | 3/4 | Two hardcoded pixel values outside the spacing scale: `paddingLeft: '2px'` (job row outer) and `paddingLeft: '16px'` (intent snippet indent) |
| 6. Experience Design | 4/4 | All 5 states wired per spec; error+retry present; loading skeleton correct; empty states with correct copy; unreadable degradation survives panel; UAT all 5 criteria passed |

**Overall: 21/24**

---

## Top 3 Priority Fixes

1. **Status line injects "Updated" prefix from `formatLastUpdated`** — breaks spec format `Phase 3 · executing · 2d ago`; renders as `Phase 3 · executing · Updated just now`, making "Updated just now" look like a status peer value. Also: `formatLastUpdated` only outputs minutes (`Updated Nm ago`) — for `last_activity` timestamps older than a day this would produce `Updated 2880m ago`. Fix: extract a `formatRelativeTime(iso)` variant that returns bare relative time without "Updated" prefix, and add hour/day formatting tiers (`1h ago`, `2d ago`). Use this in `buildStatusLine`; keep `formatLastUpdated` with its prefix for caption rows. — `client/src/components/panels/ProjectNotesPanel.tsx:42`, `client/src/lib/format.ts:63`

2. **Hover state is inert — no mechanism triggers `--accent` background** — both `JobRow` and `ProjectBlock` declare `transition: 'background 120ms ease-out'` but use React inline styles, which cannot respond to `:hover`. Spec mandates `background → var(--accent)` on hover for both. Fix: add `onMouseEnter`/`onMouseLeave` handlers that set/clear `backgroundColor: 'var(--accent)'` via a ref or state variable, or move hover-affected rows to a CSS class in `DashboardGrid.module.css` using `:hover`. — `client/src/components/panels/AgentsPanel.tsx:148-152`, `client/src/components/panels/ProjectNotesPanel.tsx:67-70`

3. **`formatDuration` produces long-form `"22 min"` below 60 minutes** — spec example shows `4m` (compact); the implementation returns `"22 min"`. The elapsed field reads `"1h 30m"` per the screenshot (correct for the ≥60 min path) but sub-hour durations will display as `"4 min"` not `"4m"`. Fix: change `formatDuration` to return `"Nm"` for durations under 60 min to match the spec example and keep the elapsed element compact alongside the badge. — `client/src/lib/format.ts:21`

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)

**PASS items (all match spec):**
- Panel headers: `AGENTS`, `NOTES` — ALL CAPS, correct. `client/src/components/panels/AgentsPanel.tsx:363`, `ProjectNotesPanel.tsx:254`
- Refresh aria-labels: `"Refresh AGENTS"`, `"Refresh NOTES"` — exact match. `AgentsPanel.tsx:365`, `ProjectNotesPanel.tsx:256`
- Section label: `JOBS` — correct. `AgentsPanel.tsx:394`
- Error headings: `Could not load AGENTS`, `Could not load NOTES` — exact match. `AgentsPanel.tsx:289`, `ProjectNotesPanel.tsx:173`
- Error body: `Check the backend is running, then retry.` — locked global copy, correct. Both panels.
- Error CTA: `Retry Connection` — correct. Both panels.
- Empty heading (agents): `No active jobs` — correct. `AgentsPanel.tsx:332`
- Empty body (agents): `Jobs from ~/.claude/jobs/ will appear here.` — correct. `AgentsPanel.tsx:342`
- Empty heading (notes): `No projects configured` — correct. `ProjectNotesPanel.tsx:216`
- Empty body (notes): `Add project paths to` + `~/.config/dailydash/config.json` — correct structure (uses `<code>` element). `ProjectNotesPanel.tsx:225-233`
- Badge text: `RUNNING`, `BLOCKED`, `DONE`, `STOPPED`, `FAILED`, `UNREADABLE` — all match. `AgentsPanel.tsx:53-60`
- Graceful degrade: `No status`, `No TODOs` — exact match. `ProjectNotesPanel.tsx:98,139`
- Job list aria-label: `"Agent job list"`. `AgentsPanel.tsx:396`
- Project list aria-label: `"Project list"`. `ProjectNotesPanel.tsx:285`

**WARNING — Status line format adds "Updated" prefix:**
- Spec: `Phase 3 · executing · 2d ago`
- Actual (sc3 screenshot): `Phase 3 · executing · Updated just now`
- Root cause: `buildStatusLine` calls `formatLastUpdated(project.last_activity)` at `ProjectNotesPanel.tsx:42`, but `formatLastUpdated` is designed for caption rows and always prepends `"Updated "`. The status line spec explicitly shows bare relative time (e.g., `2d ago`, `2h ago`) with no prefix.
- Secondary defect: `formatLastUpdated` only scales to minutes. A `last_activity` two days ago would produce `Updated 2880m ago` (not `2d ago` as the spec example shows).

**WARNING — Elapsed time `formatDuration` long-form output:**
- Spec example: `4m` (compact format in the elapsed time field)
- Implementation: `formatDuration` returns `"4 min"` for durations under 60 minutes (`format.ts:21`)
- The elapsed `1h 30m` observed in sc1 is correct (≥60 min path). Sub-hour jobs will show `"4 min"` not `"4m"`.

**WARNING — Unreadable row aria-label uses truncated id:**
- Spec: `"Job {id}, state: unreadable"` — implies full job ID
- Actual: `"Job ${displayName}, state: unreadable"` where `displayName = job.id.slice(0,8)` (`AgentsPanel.tsx:138`)
- Minor deviation; the truncated form may confuse screen-reader users trying to identify the specific job.

### Pillar 2: Visuals (3/4)

**PASS items:**
- Visual hierarchy is present: project name (weight 600) > status line (11px, muted) > TODOs (11px, foreground). Scannable top-to-bottom.
- State dot (8px circle, left-aligned) provides quick color-coded state identification per job row.
- `AlertTriangle` 12px replaces dot for unreadable — visually distinctive. sc2 screenshot confirms correct render.
- Badge right-aligned with color-mix background clearly signals state without dominating.
- Done/stopped rows at `opacity: 0.7` creates clear visual recession of terminal jobs.
- Skeleton shimmer on loading (AgentsSkeleton/NotesSkeleton) — correct shape, not tested live but code path confirmed.
- Pinned-first ordering confirmed in sc1: the pinned done job (`agent view toggle clarification`) appears above the running job.
- Section label `JOBS` with `letter-spacing: 0.06em` + uppercase matches the ALL-CAPS mission-control aesthetic.
- Icon selection correct: `Bot` for Agents (per spec), `FolderOpen` for Notes (per spec). Both 16px, `--muted-foreground`.
- Caption row updated just now + status dot visible in sc1 and sc3.

**WARNING — Hover state declared but never fires:**
- Both `JobRow` (`AgentsPanel.tsx:149`: `transition: 'background 120ms ease-out'`) and `ProjectBlock` (`ProjectNotesPanel.tsx:68`: same) declare a transition property but use React inline styles exclusively.
- Inline styles cannot respond to CSS `:hover` pseudo-class. No `onMouseEnter`/`onMouseLeave` handler sets the hover background color.
- Spec mandates: `background → var(--accent), transition 120ms ease-out, border-radius: var(--radius-sm)`.
- The hover affordance does not exist in the rendered UI — a visual interactive cue is missing.

**MINOR — Intent snippet indent uses hardcoded `16px`:**
- `paddingLeft: '16px'` at `AgentsPanel.tsx:252` offsets the intent line past the dot.
- This is geometrically correct (8px dot + 8px gap) but uses a raw pixel value. Visual alignment appears correct from sc1 intent line placement.

**MINOR — No hover state on `JOBS` section label or caption row (not called out in spec as hoverable):**
- Non-issue — spec does not call for hover on these elements.

### Pillar 3: Color (4/4)

Full token discipline observed across both panels. No violations found.

- All 32 color references (grep count) use CSS custom properties — zero hex codes, zero `rgb()` values. Confirmed: `grep -rn "#[0-9a-fA-F]\{3,8\}\|rgb(" AgentsPanel.tsx ProjectNotesPanel.tsx` returns empty.
- State token mapping matches spec exactly:
  - `running` → `var(--primary)` (blue/indigo)
  - `blocked` → `var(--status-paused)` (amber)
  - `done` → `var(--status-up)` (green)
  - `stopped` / `unreadable` → `var(--status-unknown)` (muted)
  - `failed` → `var(--status-down)` (red)
- Badge background uses spec-mandated `color-mix(in oklch, {token} 20%, transparent)` formula. `AgentsPanel.tsx:214`
- Badge border uses `color-mix(in oklch, {token} 30%, transparent)`. `AgentsPanel.tsx:216`
- Elapsed time color `var(--primary)` matches spec (same hue as RUNNING badge). `AgentsPanel.tsx:231`
- Done/stopped name color `var(--muted-foreground)` — matches spec `"Color — done/stopped"` row.
- Section label `var(--muted-foreground)` — appropriate (not explicitly contradicted by spec).
- Project name weight 600 with `var(--foreground)` — matches spec.
- Separator `var(--border)` — matches spec.
- No accent color (`var(--accent)`) applied to decorative elements — accent is reserved for hover state (which is unimplemented, but its non-use on static elements is correct).

### Pillar 4: Typography (4/4)

Two tokens, two weights — exact match to spec. No violations found.

- **Font sizes:** Only `var(--text-label)` (11px) and `var(--text-body)` (13px) appear. No Tailwind `text-*` class overrides found. Zero instances of `text-xs`, `text-sm`, `text-base`, or any other Tailwind font-size utility in these components.
- **Font weights:** Only weight `400` (regular) and weight `600` (semibold) used. Weight 600 appears solely on project name (`ProjectNotesPanel.tsx:76`) per spec. Weight 400 on all other text elements.
- **ID fallback monospace:** `fontFamily: 'ui-monospace, monospace'` applied to job IDs and config path. Correct usage: job row name fallback (`AgentsPanel.tsx:200`), empty state `<code>` path (`ProjectNotesPanel.tsx:229`).
- **Section label typography:** `font-size: var(--text-label)`, `font-weight: 400`, `letter-spacing: 0.06em`, `text-transform: uppercase`, `line-height: 20px`. Matches spec heading style. `AgentsPanel.tsx:82-91`
- **Badge font:** `font-size: var(--text-label)`, `font-weight: 400`. `AgentsPanel.tsx:210-211` — matches spec.
- **Elapsed time:** `var(--text-label)`, weight 400. `AgentsPanel.tsx:229-230` — matches spec.
- **Line-height:** 1.3 on name elements, 1.4 on intent/status/TODOs — matches spec values exactly.

### Pillar 5: Spacing (3/4)

Predominant token usage is correct; two deviations from the spacing scale found.

**PASS items:**
- `gap: 'var(--space-1)'` (4px) — job row inner gap, project block inner gap, TODO item gap. Matches spec `--space-1` between items.
- `gap: 'var(--space-2)'` (8px) — name row element gap, error/empty block gap, separator margin. Matches spec `--space-2` between jobs.
- `padding: 'var(--space-1) var(--space-2)'` — badge padding. Matches spec exactly.
- `margin: 'var(--space-2) 0'` — separator margin. Matches spec `margin: var(--space-2) 0`.
- `marginBottom: 'var(--space-1)'` — section label bottom gap. Consistent with scale.
- All icon sizes (8px dot, 12px AlertTriangle, 16px panel icons) are hardcoded pixel values — these are dimensional spec values, not spacing scale values, and are correct per spec (8px×8px dot, 12px AlertTriangle, 16px icons).
- Row height `28px` is a spec-defined dimension value, correctly applied.

**WARNING — `paddingLeft: '2px'` on JobRow outer container:**
- `AgentsPanel.tsx:151-152`: `paddingLeft: '2px', paddingRight: '2px'`
- `2px` is not in the spacing scale (`--space-1` = 4px is the smallest token). This value is not called out in the spec. A minor visual nudge with no spec backing.
- Not a UX blocker, but violates token discipline.

**WARNING — `paddingLeft: '16px'` on intent snippet:**
- `AgentsPanel.tsx:252`: `paddingLeft: '16px'`
- This is computed as `8px (dot) + 8px (--space-2 gap)`. The value `16px` matches `--space-4` in the scale, but is referenced as a raw pixel string, not `var(--space-4)`. Should be `var(--space-4)` for token consistency.
- Visually correct (alignment confirmed in sc1), but the raw value will not respond to a global spacing scale change.

### Pillar 6: Experience Design (4/4)

All five panel states implemented and wired. UAT confirmed all 5 success criteria pass. No unhandled edge cases found.

**Loading state:** `AgentsSkeleton` / `NotesSkeleton` rendered when `isLoading === true`. Both skeletons pre-exist from Phase 1. `AgentsPanel.tsx:373`, `ProjectNotesPanel.tsx:264`

**Refresh state (State 2):** `contentOpacity = isFetching && hasData ? 0.6 : 1` with `transition: 'opacity 150ms ease-out'`. Matches spec 60% fade contract. Both panels use same pattern. `AgentsPanel.tsx:358-382`, `ProjectNotesPanel.tsx:249-273`

**Error state:** Catches both `isError` (network/query failure) and `resp?.error` (envelope error field). ErrorBlock with "Could not load X" + "Retry Connection" button calling `refetch()`. Both panels. Caption dot remains as last known state.

**Empty state:** `jobs.length === 0` / `projects.length === 0` triggers EmptyBlock. Agents empty: `Bot` icon + `"No active jobs"` + instruction copy. Notes empty: `FolderOpen` icon + `"No projects configured"` + monospace config path. Both match spec.

**Populated state:** ScrollArea wraps job/project list. `aria-label` set on ScrollArea. No trailing separator on project blocks. PanelShell never conditionally unmounted (D-09/Pitfall 5 enforced). `AgentsPanel.tsx:395-414`, `ProjectNotesPanel.tsx:284-304`

**Unreadable degradation (AG-03):** AlertTriangle, UNREADABLE badge, no intent sub-line, 8-char monospace ID. sc2 screenshot confirms two unreadable rows alongside surviving normal rows — panel did not crash.

**Pinned-first ordering (AG-02):** Confirmed in sc1 — pinned DONE job appears above RUNNING job.

**Opacity dimming (done/stopped):** `opacity: isDimmed ? 0.7 : 1` on JobRow outer element. `AgentsPanel.tsx:148`

**Polling:** Both panels use `refetchInterval: 60_000` (confirmed in SUMMARY-03). Manual refresh via PanelShell button confirmed in UAT UX-03: elapsed ticked `1h 30m → 1h 31m`.

**Caption timestamp:** Live-tick via `setInterval(15_000)` in PanelShell keeps "Updated Nm ago" accurate between fetches. `PanelShell.tsx:53-57`

**Per-project graceful degrade:** `stateAvailable === false` renders `"No status"`, `todosAvailable === false` or `todos.length === 0` renders `"No TODOs"`. Block is never omitted. `ProjectNotesPanel.tsx:98,139`

**No accessibility gaps on interactive elements:** The refresh button in PanelShell has `aria-label`, state dots and badges are `aria-hidden="true"`, job rows have `aria-label="{name}, state: {state}"`, elapsed has `aria-label="{N}m elapsed"`. Intent snippet and status lines remain visible to the accessibility tree (not hidden).

---

## Registry Safety

No third-party registries. All shadcn blocks (`badge`, `button`, `scroll-area`, `separator`) are from the official registry, installed in Phase 1. Registry audit: 0 third-party blocks — skipped per protocol.

---

## Files Audited

- `client/src/components/panels/AgentsPanel.tsx` (422 lines)
- `client/src/components/panels/ProjectNotesPanel.tsx` (312 lines)
- `client/src/components/layout/DashboardGrid.tsx` (125 lines)
- `client/src/components/panels/panel-registry.ts` (74 lines)
- `client/src/components/panels/PanelShell.tsx` (read for icon/caption context)
- `client/src/lib/format.ts` (70 lines)
- `client/src/index.css` (spacing scale + token definitions)
- `.planning/phases/03-filesystem-panels/03-UI-SPEC.md` (664 lines — design contract)
- `.planning/phases/03-filesystem-panels/03-CONTEXT.md`
- `.planning/phases/03-filesystem-panels/03-01-SUMMARY.md` through `03-05-SUMMARY.md`
- `.playwright-mcp/sc1-agents.png`, `sc2-unreadable.png`, `sc3-notes-status.png`, `sc4-notes-todos.png` (screenshot evidence)
