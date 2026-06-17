---
phase: 3
slug: filesystem-panels
status: approved
shadcn_initialized: true
preset: inherited from Phase 1
created: 2026-06-16
reviewed_at: 2026-06-16
---

# Phase 3 — UI Design Contract: Filesystem Panels

> Visual and interaction contract for Phase 3: Filesystem Panels.
> This is a PANEL-SCOPE spec. It inherits the global design system from Phase 1 (`01-UI-SPEC.md`) without modification. Do NOT re-implement color tokens, spacing scale, typography, radius, shadow, or the panel shell anatomy — reference `01-UI-SPEC.md` for those. This document specifies ONLY what is new and specific to the Agents panel and Project Notes panel.

**Inherits from:** `.planning/phases/01-foundation-design-system/01-UI-SPEC.md`

---

## Design System

| Property | Value |
|----------|-------|
| Tool | shadcn/ui (already initialized in Phase 1) |
| Preset | Inherited — no re-init |
| New components added this phase | None — `badge`, `button`, `scroll-area`, `separator`, `skeleton` all installed in Phase 1 |
| Icon library | Lucide React (inherited) |
| Font | Inter (inherited) |
| Styling approach | Tailwind v4 CSS-variable tokens (inherited) |
| Animation library | Framer Motion 12.x (inherited) |
| Chart library | None — not needed for filesystem panels |

**Source:** CLAUDE.md § Recommended Stack; 03-CONTEXT.md § Stack

---

## Guiding Metaphor for These Panels

**"Live ops dashboard rows."** The Agents panel is a running-jobs board — surface active work first, let finished jobs recede. The Project Notes panel is a morning pickup briefing — one compact block per project, status at a glance, top TODOs visible without interaction. Both panels share the mission-control aesthetic: dense, terse, data-forward.

**Source:** 03-CONTEXT.md § Specific Ideas; D-01, D-05

---

## Inherited: Do Not Redefine

The following are INHERITED from `01-UI-SPEC.md` with no modifications:

| Contract | Reference |
|----------|-----------|
| Spacing scale (`--space-1` through `--space-16`) | 01-UI-SPEC § Spacing Scale |
| Typography (4 roles, 2 weights, ALL-CAPS panel headers) | 01-UI-SPEC § Typography |
| Color tokens (surface hierarchy, accent, destructive) | 01-UI-SPEC § Color |
| Status colors (`--status-up`, `--status-down`, `--status-paused`, `--status-unknown`) | 01-UI-SPEC § Status Colors |
| Panel shell anatomy (`PanelShell.tsx` + `CardHeader/CardContent/caption row`) | 01-UI-SPEC § Panel Shell Anatomy |
| Panel border, background, shadow | 01-UI-SPEC § Panel Shell Anatomy |
| Motion language (entrance, hover, refresh icon, panel data refresh) | 01-UI-SPEC § Motion Language |
| Shimmer skeleton animation | 01-UI-SPEC § Loading States: Shimmer Skeleton |
| Accessibility baseline (contrast, focus ring, reduced motion, ARIA) | 01-UI-SPEC § Accessibility Baseline |
| Radius and shadow tokens | 01-UI-SPEC § Radius + Shadow |
| Bento grid slots: Agents = col 1 row 2, Project Notes = col 2 row 2 | 01-UI-SPEC § Layout: Bento Grid |
| Error state pattern (ErrorBlock, Retry Connection) | 01-UI-SPEC § Copywriting Contract |
| Stagger index: Agents = 3, Notes = 4 | 01-UI-SPEC § Motion Language |

---

## New Semantic Token: Agent State Colors

Agent job states map to colored indicators. The `--status-*` tokens are reserved for uptime (per 01-UI-SPEC). A new set of agent-state tokens is added in `src/index.css` using the same color palette family:

| Token | Dark value | Light value | State | Semantic |
|-------|-----------|-------------|-------|---------|
| `--agent-running` | `oklch(0.60 0.19 264)` ≈ `#4f6ef7` | `oklch(0.50 0.22 264)` ≈ `#3451e8` | running | Active work — use `--primary` (same hue, no new token needed) |
| `--agent-blocked` | `oklch(0.75 0.18 75)` ≈ `#f59e0b` | `oklch(0.60 0.18 75)` ≈ `#d97706` | blocked | Same as `--status-paused` — use that token, no new token needed |
| `--agent-done` | `oklch(0.70 0.18 145)` ≈ `#22c55e` | `oklch(0.50 0.18 145)` ≈ `#16a34a` | done | Same as `--status-up` — use that token, no new token needed |
| `--agent-stopped` | `oklch(0.60 0.02 264)` ≈ `#8890aa` | `oklch(0.50 0.02 264)` ≈ `#6b7280` | stopped | Same as `--status-unknown` — use that token, no new token needed |
| `--agent-failed` | `oklch(0.60 0.22 25)` ≈ `#ef4444` | `oklch(0.50 0.22 25)` ≈ `#dc2626` | failed | Same as `--status-down` — use that token, no new token needed |
| `--agent-unreadable` | same as `--status-unknown` | same | unreadable | Graceful degradation indicator |

**Implementation note:** No new CSS custom properties are required. The executor maps agent state to existing `--status-*` and `--primary` tokens as follows:

| Job state | Color token | Badge text |
|-----------|-------------|------------|
| `running` | `--primary` (blue/indigo) | `RUNNING` |
| `blocked` | `--status-paused` (amber) | `BLOCKED` |
| `done` | `--status-up` (green) | `DONE` |
| `stopped` | `--status-unknown` (muted) | `STOPPED` |
| `failed` | `--status-down` (red) | `FAILED` |
| `unreadable` | `--status-unknown` (muted) | `UNREADABLE` |

**Source:** 03-CONTEXT.md D-04; 01-UI-SPEC § Status Colors (re-use principle)

---

## Panel A: Agents Panel

### Layout

The Agents panel occupies a 1-column × 1-row bento slot (bottom row, col 1). Its `CardContent` is a single scrollable list of job rows, with a section label above.

```
┌──────────────────────────────────────────────────────┐
│  [BotIcon 16px]  AGENTS                [RefreshIcon] │  ← PanelShell CardHeader (inherited)
├──────────────────────────────────────────────────────┤
│  JOBS  [--text-label, ALL CAPS]                      │  ← Section label row (20px)
│  ┌────────────────────────────────────────────────┐  │
│  │  [dot]  my-project setup       [RUNNING] 4m   │  │  ← job row (28px) — running with elapsed
│  │  [dot]  debug auth flow        [BLOCKED]      │  │  ← job row (28px) — blocked, no elapsed
│  │         intent snippet text...                │  │  ← intent line (--text-label)
│  │  [dot]  gsd new project setup  [DONE]         │  │  ← job row (28px) — done
│  │  [!]    job-xyz                [UNREADABLE]   │  │  ← unreadable row
│  │  ← ScrollArea wraps full list ─────────────── │  │
│  └────────────────────────────────────────────────┘  │
│  Updated 2m ago                              [dot]   │  ← PanelShell caption row (inherited)
└──────────────────────────────────────────────────────┘
```

**CardContent layout:** `display: flex; flex-direction: column; height: 100%; overflow: hidden`
- Section label row: `flex: 0 0 auto`
- ScrollArea wrapping job list: `flex: 1 1 0; min-height: 0`

### Agent Job Row Anatomy

Each job entry is one row. Two visual modes: standard row (all states) and the intent sub-line (all states — shown below the job name).

```
[dot]  [job-name]  ·········  [state-badge]  [elapsed?]
       [intent snippet — truncated to one line]
```

**Row height:** The name row is 28px (compact density rule). The intent snippet adds a second line of 16px (--text-label line-height 1.4 × 11px ≈ 15.4px, rounded to 16px). Total row height for a job with an intent snippet: 28px + 4px gap + 16px = 48px. Jobs without an intent value (null/empty) render at 28px only.

**Row gap between jobs:** `--space-2` (8px).

**Hover state:** background → `--accent`, transition 120ms ease-out, `border-radius: var(--radius-sm)`.

**Cursor:** Default (no click action on job rows in Phase 3).

#### State Dot

| Property | Value |
|----------|-------|
| Size | 8px × 8px |
| Shape | `border-radius: var(--radius-full)` (circle) |
| Color | Per state mapping table above (`var(--primary)` for running, `var(--status-paused)` for blocked, etc.) |
| Position | Left-aligned, vertically centered on the name row (top 14px of the row) |
| Flex shrink | 0 |
| ARIA | `aria-hidden="true"` — the `<li>` aria-label carries state semantics |

For the `unreadable` state, replace the dot with an exclamation mark icon: `AlertTriangle` from Lucide, 12px, color `var(--status-unknown)`.

#### Job Name

| Property | Value |
|----------|-------|
| Font size | `--text-body` (13px) |
| Font weight | 400 (Regular) |
| Color — running/blocked/failed | `--foreground` |
| Color — done/stopped | `--muted-foreground` (reduced emphasis; terminal jobs recede) |
| Color — unreadable | `--muted-foreground` |
| Overflow | `text-overflow: ellipsis; overflow: hidden; white-space: nowrap` |
| Flex | `1 1 0` |

**Name source rule:** Use `name` field if present (non-empty string). Fall back to the first 40 characters of `intent`. If both are absent, use the job ID (shortened to 8 characters, monospace: `font-family: ui-monospace, monospace`).

#### Intent Snippet

Rendered on a second line below the job name. Only rendered when `intent` is a non-empty string.

| Property | Value |
|----------|-------|
| Font size | `--text-label` (11px) |
| Font weight | 400 (Regular) |
| Color | `--muted-foreground` |
| Line height | 1.4 |
| Overflow | `text-overflow: ellipsis; overflow: hidden; white-space: nowrap` |
| Max width | Full row width (same as name) |
| Left indent | Aligns under the job name (offset past the dot + gap) |

#### State Badge

Right-aligned, `flex-shrink: 0`. Uses shadcn `Badge` with inline style override — same pattern as UptimePanel.

| State | Badge text | Background | Text color |
|-------|-----------|------------|------------|
| running | `RUNNING` | `color-mix(in oklch, var(--primary) 20%, transparent)` | `var(--primary)` |
| blocked | `BLOCKED` | `color-mix(in oklch, var(--status-paused) 20%, transparent)` | `var(--status-paused)` |
| done | `DONE` | `color-mix(in oklch, var(--status-up) 20%, transparent)` | `var(--status-up)` |
| stopped | `STOPPED` | `color-mix(in oklch, var(--status-unknown) 20%, transparent)` | `var(--status-unknown)` |
| failed | `FAILED` | `color-mix(in oklch, var(--status-down) 20%, transparent)` | `var(--status-down)` |
| unreadable | `UNREADABLE` | `color-mix(in oklch, var(--status-unknown) 20%, transparent)` | `var(--status-unknown)` |

| Property | Value |
|----------|-------|
| Badge font size | `--text-label` (11px) |
| Badge font weight | 400 |
| Badge padding | `var(--space-1) var(--space-2)` (4px 8px) |
| Badge border-radius | `var(--radius-sm)` (4px) |
| Badge border | `1px solid color-mix(in oklch, currentColor 30%, transparent)` |
| Badge flex-shrink | 0 |
| Badge vertical alignment | Aligned to the name row (top 14px), not the intent sub-line |

#### Elapsed Time (running jobs only)

Running jobs show elapsed time to the right of the badge, not inside it. Computed as `Date.now() - createdAt`. Use existing `formatDuration` from `client/src/lib/format.ts`.

| Property | Value |
|----------|-------|
| Text | e.g. `4m`, `1h 12m` — output of `formatDuration` |
| Font size | `--text-label` (11px) |
| Font weight | 400 |
| Color | `var(--primary)` — matches the running badge color |
| Position | To the right of the badge, `gap: var(--space-1)` |
| Flex-shrink | 0 |

**Source:** 03-CONTEXT.md D-03

#### Done/Stopped Row Dimming

Rows with state `done` or `stopped` apply `opacity: 0.7` to the entire row element (dot + name + intent + badge). This echoes the `paused` row treatment in the Uptime panel and makes terminal jobs recede visually. `failed` and `blocked` jobs do NOT dim — they need attention.

**Source:** 03-CONTEXT.md D-01, D-02 (problems-first, active-first bias)

#### Unreadable Row

When a job's `state.json` cannot be parsed (malformed, partial, Zod validation failure), the backend returns an `unreadable` job record with only the job ID. The row renders:

```
[AlertTriangle 12px]  job-fa70ee41  [UNREADABLE]
```

- No intent sub-line (no data to show)
- Job ID displayed in 8-character truncated form, `font-family: ui-monospace, monospace`, `--text-label` (11px), `--muted-foreground`
- Row height: 28px only (no intent sub-line)
- No dimming (opacity 1.0 — the "unreadable" badge calls attention)

**Source:** 03-CONTEXT.md D-04 (AG-03)

### Job Ordering (Visual Contract)

Jobs render in this order, top to bottom (D-01, D-02):

1. **Pinned jobs** (from `pins.json`) — in pin list order, regardless of state
2. **Running** jobs — most-recently-updated first within this group
3. **Blocked** jobs — most-recently-updated first
4. **Failed** jobs — most-recently-updated first
5. **Done / Stopped** jobs — only those updated within the last 24 hours, most-recently-updated first

Jobs updated more than 24 hours ago AND in a terminal state (done/stopped) are NOT rendered. No "show N older" link in Phase 3.

**Source:** 03-CONTEXT.md D-01, D-02

### Agents Panel: Caption Dot Logic

| Panel status dot | Condition |
|-----------------|-----------|
| `--status-down` (red) | Any job is `failed` |
| `--status-paused` (amber) | No failed jobs, but one or more `blocked` |
| `--primary` (blue) | No failed/blocked, one or more `running` |
| `--status-up` (green) | All visible jobs are `done` |
| `--status-unknown` (muted) | No jobs visible (all hidden by recency filter or empty dir) |

**Implementation note:** The caption dot accepts the `statusDot` prop on `PanelShell` which only knows `up | down | paused | unknown`. Map:
- `failed` → pass `"down"`
- `blocked` → pass `"paused"`
- `running` → pass `"up"` (close enough; the blue is encoded in the badge, not the caption dot)
- all done → pass `"up"`
- empty → pass `"unknown"`

### Agents Panel: States

All states render inside the inherited `PanelShell` wrapper. The panel card does not unmount between states.

#### State 1: Loading (initial fetch)

Replace the section label + job list with the existing `AgentsSkeleton` from `PanelSkeletons.tsx`:
- 3 shimmer rows: `[8px circle] [bar 50-74%] [40px bar right]`
- Full `CardContent` height
- Caption row: "Updated just now", `--status-unknown` dot

No modification to `AgentsSkeleton` needed.

#### State 2: Data Refresh (panel already populated, refetch in progress)

Per inherited motion contract:
- Panel content area fades to 60% opacity (`opacity: 1 → 0.6`, 150ms)
- RefreshIcon in header spins
- On data arrival, content returns to `opacity: 1` (150ms)
- Job list stays visible during fade; no skeleton replacement

#### State 3: Error State

Replace section + list with centered error block (identical pattern to UptimePanel `ErrorBlock`):

```
[AlertCircle 16px, --status-down]
Could not load AGENTS
Check the backend is running, then retry.
[Retry Connection]  ← Button variant="outline" size="sm"
```

Caption row: last successful timestamp or "just now". Status dot: `--status-down`.

#### State 4: Empty — No Jobs

**Trigger:** `~/.claude/jobs/` is empty, or all jobs are filtered out by the 24h recency window and no running/blocked/failed jobs exist.

```
[BotIcon 16px, --muted-foreground]
No active jobs
Jobs from ~/.claude/jobs/ will appear here.
```

| Element | Spec |
|---------|------|
| Layout | Centered column, `gap: var(--space-2)`, `text-align: center` |
| Icon | `Bot` from Lucide, 16px, `--muted-foreground` |
| Heading copy | "No active jobs" |
| Heading font | `--text-body` (13px), weight 400, `--foreground` |
| Body copy | "Jobs from ~/.claude/jobs/ will appear here." |
| Body font | `--text-label` (11px), `--muted-foreground` |

Caption row: timestamp present. Status dot: `--status-unknown`.

#### State 5: Populated (normal state)

Section label + scrollable job list renders with live data. Caption row: "Updated Nm ago". Status dot per logic above.

---

## Panel B: Project Notes Panel

### Layout

The Project Notes panel occupies a 1-column × 1-row bento slot (bottom row, col 2). Its `CardContent` is a list of project blocks, one per configured project directory.

```
┌──────────────────────────────────────────────────────┐
│  [FolderOpen 16px]  NOTES              [RefreshIcon] │  ← PanelShell CardHeader (inherited)
├──────────────────────────────────────────────────────┤
│  ┌─ project block ─────────────────────────────────┐ │
│  │  dailydash                                      │ │  ← project name (--text-body, weight 600)
│  │  Phase 3 · executing · 2d ago   [--text-label]  │ │  ← status line
│  │  - [ ] Set up OAuth consent screen              │ │  ← TODO item (--text-label)
│  │  - [ ] Test refresh token flow                  │ │
│  │  - [ ] Add weather panel endpoint               │ │
│  └─────────────────────────────────────────────────┘ │
│  ┌─ 1px separator (--border) ──────────────────────┐ │
│  └─────────────────────────────────────────────────┘ │
│  ┌─ project block ─────────────────────────────────┐ │
│  │  waling-waling                                  │ │
│  │  No status · —                  [--text-label]  │ │  ← graceful degradation
│  │  No TODOs                       [--text-label]  │ │
│  └─────────────────────────────────────────────────┘ │
│  ← ScrollArea wraps all project blocks ─────────────  │
│  Updated 5m ago                              [dot]   │  ← PanelShell caption row (inherited)
└──────────────────────────────────────────────────────┘
```

**CardContent layout:** `display: flex; flex-direction: column; height: 100%; overflow: hidden`
- ScrollArea wrapping project block list: `flex: 1 1 0; min-height: 0`

**Project block separator:** A `Separator` (`1px solid var(--border)`) between project blocks. The separator has `margin: var(--space-2) 0` (8px above and below). No separator after the last block.

### Project Block Anatomy

Each configured project renders as a compact block: name line + status line + TODO lines.

#### Project Name Line

| Property | Value |
|----------|-------|
| Font size | `--text-body` (13px) |
| Font weight | 600 (Semibold) — elevated from the body default to make the project name a clear heading |
| Color | `--foreground` |
| Line height | 1.3 |
| Overflow | `text-overflow: ellipsis; overflow: hidden; white-space: nowrap` |

**Name source:** The `name` field from `.planning/STATE.md` frontmatter if available. Fall back to the last path segment of `projectDir` (e.g. `dailydash` from `/path/to/dailydash`).

#### Status Line

Parsed from `.planning/STATE.md` frontmatter. Format:

```
{phase_label} · {status} · {last_activity_relative}
```

Example: `Phase 3 · executing · 2d ago`

When `milestone_name` is present and not "milestone", prepend it:
```
{milestone_name} / Phase {N} · {status} · {last_activity_relative}
```

| Property | Value |
|----------|-------|
| Font size | `--text-label` (11px) |
| Font weight | 400 (Regular) |
| Color | `--muted-foreground` |
| Line height | 1.4 |
| Separator character | ` · ` (space, middle dot, space) |
| Relative time | Use `formatLastUpdated` from `client/src/lib/format.ts` applied to `last_activity` field |
| Overflow | `text-overflow: ellipsis; overflow: hidden; white-space: nowrap` |

**Graceful degradation (D-10):** If `.planning/STATE.md` is missing or unparseable, render: `No status` in `--muted-foreground`. Do not omit the block.

#### TODO Items

Up to 3 unchecked items (`- [ ]` markdown task-list syntax, excluding `- [x]`). Sourced from `<projectDir>/TODO.md`, falling back to `<projectDir>/.planning/TODO.md`.

Each TODO item renders as a single line:

| Property | Value |
|----------|-------|
| Font size | `--text-label` (11px) |
| Font weight | 400 (Regular) |
| Color | `--foreground` at 90% (use `--foreground` directly — no opacity reduction needed at 11px) |
| Line height | 1.4 |
| Prefix | `–` (en-dash) + `var(--space-2)` gap before text |
| Overflow | `text-overflow: ellipsis; overflow: hidden; white-space: nowrap` |
| Gap between items | `var(--space-1)` (4px) |
| Top margin from status line | `var(--space-1)` (4px) |

**Graceful degradation (D-10):** If TODO.md is missing or has zero unchecked items, render a single line: `No TODOs` in `--muted-foreground`, `--text-label`. Do not omit or collapse the block.

#### Project Block Container

| Property | Value |
|----------|-------|
| Padding | 0 (ScrollArea padding provides breathing room) |
| Gap between name/status/TODOs | `var(--space-1)` (4px) — tight, compact |
| Hover state | background → `--accent`, transition 120ms ease-out, `border-radius: var(--radius-sm)` on the whole block |
| Cursor | Default (no click action in Phase 3) |

### Project Notes Panel: States

All states render inside the inherited `PanelShell` wrapper.

#### State 1: Loading (initial fetch)

Replace project list with the existing `NotesSkeleton` from `PanelSkeletons.tsx`:
- 2 blocks of [name bar + TODO bar]
- Full `CardContent` height
- Caption row: "Updated just now", `--status-unknown` dot

No modification to `NotesSkeleton` needed.

#### State 2: Data Refresh

Per inherited motion contract (same as all panels — 60% opacity fade).

#### State 3: Error State

```
[AlertCircle 16px, --status-down]
Could not load NOTES
Check the backend is running, then retry.
[Retry Connection]  ← Button variant="outline" size="sm"
```

Caption row: last successful timestamp. Status dot: `--status-down`.

#### State 4: Empty — No Projects Configured

**Trigger:** `config.json` `projectDirs` is empty or absent.

```
[FolderOpen 16px, --muted-foreground]
No projects configured
Add project paths to
~/.config/dailydash/config.json
```

| Element | Spec |
|---------|------|
| Layout | Centered column, `gap: var(--space-2)`, `text-align: center` |
| Icon | `FolderOpen` from Lucide, 16px, `--muted-foreground` |
| Heading copy | "No projects configured" |
| Heading font | `--text-body` (13px), weight 400, `--foreground` |
| Body copy | "Add project paths to" + newline + `~/.config/dailydash/config.json` |
| Path font | `font-family: ui-monospace, monospace`, `--text-label` (11px), `--muted-foreground` |

Caption row: no timestamp. Status dot: `--status-unknown`.

#### State 5: Populated (normal state)

ScrollArea wrapping project blocks renders with live data. Individual blocks degrade gracefully (no status / no TODOs) per D-10. Caption row: "Updated Nm ago". Status dot: `--status-unknown` (these panels have no health semantics — the dot is always muted).

---

## Icon Selection

| Usage | Lucide Icon | Size | Color |
|-------|------------|------|-------|
| Agents panel header | `Bot` | 16px | `--muted-foreground` |
| Agents error state | `AlertCircle` | 16px | `var(--status-down)` |
| Agents empty state | `Bot` | 16px | `--muted-foreground` |
| Agents unreadable row indicator | `AlertTriangle` | 12px | `var(--status-unknown)` |
| Project Notes panel header | `FolderOpen` | 16px | `--muted-foreground` |
| Project Notes error state | `AlertCircle` | 16px | `var(--status-down)` |
| Project Notes empty state | `FolderOpen` | 16px | `--muted-foreground` |

**Source:** Claude's discretion (03-CONTEXT.md § Discretion)

---

## Scroll Behavior

| Panel | Section | Scroll |
|-------|---------|--------|
| Agents | Job list | `ScrollArea` wraps the full list. `aria-label="Agent job list"`. Scrollbar: shadcn default (thin, muted, auto-hide). |
| Project Notes | Project block list | `ScrollArea` wraps all project blocks. `aria-label="Project list"`. Same scrollbar treatment. |

Both panels are `1-col × 1-row` (the shorter bottom-row slots), so overflow is likely on any non-trivial number of jobs or projects. The `ScrollArea` is required.

---

## Polling and Refresh (Visual Contracts Only)

| Behavior | Spec |
|----------|------|
| Auto-poll interval | 60 seconds (TanStack Query `refetchInterval: 60_000`) — matches uptime panel heartbeat (D-11) |
| Manual refresh | Clicking the header RefreshIcon triggers immediate refetch; icon enters spin state (inherited motion contract) |
| No backend cache | Filesystem reads are cheap, no rate limit — each request reads fresh from disk (D-12) |
| Caption timestamp | Updates every refetch completion; relative format "Updated Nm ago" / "Updated just now" |
| Independent panels | `AgentsPanel` and `ProjectNotesPanel` each have independent `useAgents` / `useNotes` hooks — one panel's error does not affect the other (D-13) |

---

## Copywriting Contract (Phase 3 Panels)

Global copy (error state heading/body, caption format) is inherited from `01-UI-SPEC.md § Copywriting Contract` and must not be changed.

### Agents Panel Copy

| Element | Copy |
|---------|------|
| Panel header name | `AGENTS` (ALL CAPS, inherited rule) |
| Refresh aria-label | `"Refresh AGENTS"` |
| Section label | `JOBS` |
| Error heading | `Could not load AGENTS` |
| Error body | `Check the backend is running, then retry.` (global, locked) |
| Error CTA | `Retry Connection` (global, locked) |
| Empty heading | `No active jobs` |
| Empty body | `Jobs from ~/.claude/jobs/ will appear here.` |
| Unreadable badge | `UNREADABLE` |
| State badge — running | `RUNNING` |
| State badge — blocked | `BLOCKED` |
| State badge — done | `DONE` |
| State badge — stopped | `STOPPED` |
| State badge — failed | `FAILED` |
| Job list aria-label | `"Agent job list"` |
| Row aria-label | `"{job-name}, state: {state}"` (applied to the `<li>` element) |
| Unreadable row aria-label | `"Job {id}, state: unreadable"` |
| Caption — last updated | `Updated {N}m ago` / `Updated just now` (global, locked) |

### Project Notes Panel Copy

| Element | Copy |
|---------|------|
| Panel header name | `NOTES` (ALL CAPS, inherited rule) |
| Refresh aria-label | `"Refresh NOTES"` |
| Error heading | `Could not load NOTES` |
| Error body | `Check the backend is running, then retry.` (global, locked) |
| Error CTA | `Retry Connection` (global, locked) |
| Empty heading | `No projects configured` |
| Empty body | `Add project paths to` + newline + `~/.config/dailydash/config.json` |
| No status (graceful degrade) | `No status` |
| No TODOs (graceful degrade) | `No TODOs` |
| Status line format | `{phase_label} · {status} · {relative_time}` |
| Project list aria-label | `"Project list"` |
| Project block aria-label | `"{project-name} project"` (applied to the block container) |
| Caption — last updated | `Updated {N}m ago` / `Updated just now` (global, locked) |

**Voice:** Terse and factual (inherited from Phase 1). No exclamation points. No "Oops". No anthropomorphic copy.

**Source:** 03-CONTEXT.md D-05, D-06, D-07, D-10; 01-UI-SPEC § Copywriting Contract

---

## Skeleton Shapes

Both skeletons already exist in `PanelSkeletons.tsx` (scaffolded in Phase 1). No modifications needed.

| Panel | Skeleton component | Shape |
|-------|--------------------|-------|
| Agents | `AgentsSkeleton` | 3 rows: `[8px circle] [bar 50-74%] [40px bar right]` — 28px row height, `--space-2` gaps |
| Project Notes | `NotesSkeleton` | 2 blocks: `[name bar 50-60%] [TODO bar 70-78%]` — with `4px` gap between name/TODO within each block |

**Source:** `client/src/components/panels/PanelSkeletons.tsx` (already implemented per 01-UI-SPEC spec)

---

## Accessibility (Phase 3 Additions)

Inherits all rules from `01-UI-SPEC.md § Accessibility Baseline`. Additions specific to these panels:

### Agents Panel

| Rule | Requirement |
|------|-------------|
| Job list | Render as `<ul role="list">` with each row as `<li>` |
| Job row | `aria-label="{job-name}, state: {state}"` on the `<li>` |
| State badge | `aria-hidden="true"` — the `<li>` aria-label communicates state |
| State dot | `aria-hidden="true"` — the `<li>` aria-label communicates state |
| Intent snippet | `aria-hidden="false"` — it is descriptive content (not decorative) |
| Elapsed time | `aria-label="{N}m elapsed"` on the elapsed element |
| ScrollArea | `aria-label="Agent job list"` |
| Caption dot | `aria-label="Panel status: {up/down/paused/unknown}"` (inherited PanelShell behavior) |

### Project Notes Panel

| Rule | Requirement |
|------|-------------|
| Project list | Render as a `<div role="list">` (block display) with each project block as `<div role="listitem">` |
| Project block | `aria-label="{project-name} project"` on the block container |
| TODO items | Render as `<ul role="list">` with `<li>` per item |
| Status line | `aria-hidden="false"` — it is descriptive content |
| No status / No TODOs | Render as `<p>` elements with `aria-hidden="false"` |
| ScrollArea | `aria-label="Project list"` |

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official (`https://ui.shadcn.com`) | `badge`, `button`, `scroll-area`, `separator` (all installed in Phase 1) | Not required — official registry |

No third-party registries are used in Phase 3. No new shadcn components are needed — Phase 1 installed all required components.

---

## Pre-population Audit

| Decision | Source | Status |
|----------|--------|--------|
| Active-first view: running/blocked shown; terminal jobs hidden after 24h | 03-CONTEXT.md D-01 | Locked — job ordering and recency window |
| Ordering: pinned → running → blocked → failed → done/stopped (by recency) | 03-CONTEXT.md D-02 | Locked — visual ordering contract |
| Each job row: name + colored badge + relative last-updated; running adds elapsed; one-line intent snippet | 03-CONTEXT.md D-03 | Locked — row anatomy |
| Per-job Zod validation; malformed → unreadable indicator, panel survives | 03-CONTEXT.md D-04 (AG-03) | Locked — unreadable row spec |
| One block per project; no expand/collapse | 03-CONTEXT.md D-05 | Locked — project block layout |
| Status line: phase + status + last activity | 03-CONTEXT.md D-06 | Locked — status line format |
| First 3 unchecked TODOs (`- [ ]`) per project | 03-CONTEXT.md D-07 | Locked — TODO display |
| TODO lookup: `<projectDir>/TODO.md` first, then `<projectDir>/.planning/TODO.md` | 03-CONTEXT.md D-08 | Locked — file resolution |
| Projects from config.json `projectDirs`, no auto-discovery | 03-CONTEXT.md D-09 | Locked — config source |
| Missing files degrade gracefully: "No status" / "No TODOs" inline | 03-CONTEXT.md D-10 | Locked — graceful degradation copy |
| Both panels auto-poll 60s + manual refresh | 03-CONTEXT.md D-11 | Locked — polling contract |
| No backend cache (filesystem, no rate limit) | 03-CONTEXT.md D-12 | Locked — no cache design |
| Separate /api/agents + /api/notes; independent hooks | 03-CONTEXT.md D-13 | Locked — panel independence |
| Agent state → color token mapping (reuse --status-* and --primary) | Claude's discretion | Decided here — no new tokens |
| Caption dot for agents: failed→down, blocked→paused, running→up, done→up, empty→unknown | Claude's discretion | Decided here |
| Caption dot for notes: always --status-unknown (no health semantics) | Claude's discretion | Decided here |
| pins.json is an empty array `[]` — no pinned jobs currently; schema confirmed | Observed at ~/.claude/jobs/pins.json | Confirmed — array of IDs |
| state.json state values observed: done, stopped (+ running, blocked, failed from context) | Observed job files | Confirmed |
| state.json key fields: state, intent, name, nameSource, createdAt, updatedAt, firstTerminalAt, cwd, detail, daemonShort | Observed job files | Confirmed |
| AgentsSkeleton and NotesSkeleton already implemented in PanelSkeletons.tsx | Codebase scan | Confirmed — no changes needed |
| Bot icon for Agents panel header | Claude's discretion | Semantic match for "agent/job" |
| FolderOpen icon for Project Notes header | Claude's discretion | Semantic match for "project files" |
| Done/stopped rows: opacity 0.7 to recede terminal jobs | Claude's discretion | Consistent with uptime paused dimming pattern |

No unresolved questions. All design contract decisions are pre-populated from locked upstream artifacts, codebase inspection, and discretion calls made above.

---

## Checker Sign-Off

- [x] Dimension 1 Copywriting: PASS
- [x] Dimension 2 Visuals: PASS
- [x] Dimension 3 Color: PASS
- [x] Dimension 4 Typography: PASS
- [x] Dimension 5 Spacing: PASS
- [x] Dimension 6 Registry Safety: PASS

**Approval:** approved 2026-06-16
