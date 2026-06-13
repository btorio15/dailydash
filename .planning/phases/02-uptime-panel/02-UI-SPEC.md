---
phase: 2
slug: uptime-panel
status: approved
shadcn_initialized: true
preset: inherited from Phase 1
created: 2026-06-13
reviewed_at: 2026-06-13
---

# Phase 2 — UI Design Contract: Uptime Panel

> Visual and interaction contract for Phase 2: Uptime Panel.
> This is a PANEL-SCOPE spec. It inherits the global design system from Phase 1 (`01-UI-SPEC.md`) without modification. Do NOT re-implement color tokens, spacing scale, typography, radius, shadow, or the panel shell anatomy — reference `01-UI-SPEC.md` for those. This document specifies ONLY what is new and specific to the Uptime panel.

**Inherits from:** `.planning/phases/01-foundation-design-system/01-UI-SPEC.md`

---

## Design System

| Property | Value |
|----------|-------|
| Tool | shadcn/ui (already initialized in Phase 1) |
| Preset | Inherited — no re-init |
| New components added this phase | `scroll-area` (already installed in Phase 1) — no new components needed |
| Icon library | Lucide React (inherited) |
| Font | Inter (inherited) |
| Styling approach | Tailwind v4 CSS-variable tokens (inherited) |
| Animation library | Framer Motion 12.x (inherited) |
| Chart library | None — Recharts is deferred to Phase 4+ (UP-04 is deferred) |

**Source:** 02-CONTEXT.md Deferred Ideas; CLAUDE.md stack

---

## Guiding Metaphor for This Panel

**"Morning alert board."** The Uptime panel surfaces problems first, always. Any monitor that is down must be unmissable at a glance. The digest section is a "what happened while you slept" briefing — dense, terse, no decoration. Every design choice defers to data clarity over aesthetics.

**Source:** 02-CONTEXT.md § Specific Ideas; D-06 (down-first ordering)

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
| Bento grid slot: Uptime = col 1, row span 2 | 01-UI-SPEC § Layout: Bento Grid |

---

## Panel-Level Layout: Two-Section Split

The Uptime panel occupies a 1-column × 2-row bento slot (the tallest single-column slot in the grid). Its `CardContent` is divided into two stacked sections:

```
┌──────────────────────────────────────────────────────┐
│  [ActivityIcon 16px]  UPTIME           [RefreshIcon] │  ← PanelShell CardHeader (inherited)
├──────────────────────────────────────────────────────┤
│  ┌─ DIGEST SECTION ─────────────────────────────┐   │
│  │  "SINCE LAST OPEN"  [--text-label, ALL CAPS] │   │  ← Section label row (6px dot + label)
│  │  ┌──────────────────────────────────────────┐│   │
│  │  │  marketing-site — down 22 min, rec 7:34a ││   │  ← digest entries OR clean-state copy
│  │  │  api.example.com — still down (1h 12m)   ││   │
│  │  └──────────────────────────────────────────┘│   │
│  └──────────────────────────────────────────────┘   │
│  ┌─ 1px separator (--border) ──────────────────┐    │
│  └──────────────────────────────────────────────┘   │
│  ┌─ MONITORS SECTION ────────────────────────────┐  │
│  │  "MONITORS"  [--text-label, ALL CAPS]         │  │  ← Section label row
│  │  ┌──────────────────────────────────────────┐│   │
│  │  │  [dot]  marketing-site          [UP]     ││   │  ← monitor row (28px)
│  │  │  [dot]  api.example.com        [DOWN]    ││   │
│  │  │  [dot]  staging               [PAUSED]   ││   │
│  │  └──────────────────────────────────────────┘│   │
│  │  ← scroll-area if list overflows available h │    │
│  └──────────────────────────────────────────────┘   │
│  Updated 2m ago                          [dot]      │  ← PanelShell caption row (inherited)
└──────────────────────────────────────────────────────┘
```

### Section Vertical Space Division

The panel `CardContent` uses `display: flex; flex-direction: column` with the following allocation:

| Section | Flex behavior | Notes |
|---------|--------------|-------|
| Digest section | `flex: 0 0 auto` — shrinks to fit its content | Caps at 4 entries before showing "see all" link is out of scope; show up to the first 5 entries, let the section grow naturally. If zero events, the clean-state line takes one row. |
| Separator | `flex: 0 0 1px` — fixed 1px | `1px solid var(--border)` |
| Monitors section | `flex: 1 1 0` — grows to fill remaining space | Contains a `ScrollArea` that clips if the list is long |

The digest section sits at the top. Rationale: it is the "morning briefing" — the first thing the eye needs when opening the dashboard. The live monitor list is the ongoing status reference, read below the digest.

**Padding inside each section:** `var(--space-2)` vertical + horizontal (matches `CardContent` padding already applied — do NOT double-pad; sections inherit the `CardContent` padding and add no additional outer margin).

---

## Section Labels

Both sections have a compact section label row above their content:

| Property | Value |
|----------|-------|
| Font size | `--text-label` (11px) |
| Font weight | 400 (Regular) |
| Color | `--muted-foreground` |
| Letter spacing | `0.06em` |
| Text transform | `uppercase` |
| Row height | 20px |
| Bottom margin below label | `var(--space-1)` (4px) |

Section label renders as:
```
SINCE LAST OPEN
MONITORS
```

No icon. No decoration. Pure label.

---

## Monitor Row Anatomy

Each live monitor entry is one row inside the MONITORS section.

```
[status-dot]  [monitor-name]  ·············  [status-badge]
```

| Element | Spec |
|---------|------|
| Row height | 28px (compact density rule — inherited) |
| Row padding | 0 (section `--space-2` padding already applied to container) |
| Row gap between items | `--space-2` (8px) |
| Hover state | background → `--accent`, transition 120ms ease-out (inherited motion contract) |
| Cursor | Default (no click action on this row in Phase 2) |

### Status Dot

| Property | Value |
|----------|-------|
| Size | 8px × 8px |
| Shape | `border-radius: var(--radius-full)` (circle) |
| Color — up | `var(--status-up)` |
| Color — down | `var(--status-down)` |
| Color — paused | `var(--status-paused)` |
| Color — unknown | `var(--status-unknown)` |
| Position | Left-aligned, vertically centered in the 28px row |
| Flex shrink | 0 |
| ARIA | `aria-label="Status: up"` / `"Status: down"` / `"Status: paused"` |

The status dot is the primary at-a-glance signal. It is visible even without reading the badge.

### Monitor Name

| Property | Value |
|----------|-------|
| Font size | `--text-body` (13px) |
| Font weight | 400 (Regular) |
| Color — up | `--foreground` |
| Color — down | `--foreground` (name stays full color; the dot + badge carry the status) |
| Color — paused | `--muted-foreground` (reduced emphasis per D-07; combined with `opacity: 0.55` on the whole row) |
| Overflow | `text-overflow: ellipsis; overflow: hidden; white-space: nowrap` |
| Flex | `1 1 0` — takes available space, truncates |

### Status Badge

The Badge is right-aligned within the row. Uses the shadcn `Badge` component with a custom `style` override — no new variants needed.

| Status | Badge text | Badge background | Badge text color |
|--------|-----------|-----------------|-----------------|
| Up | UP | `color-mix(in oklch, var(--status-up) 20%, transparent)` | `var(--status-up)` |
| Down | DOWN | `color-mix(in oklch, var(--status-down) 20%, transparent)` | `var(--status-down)` |
| Paused | PAUSED | `color-mix(in oklch, var(--status-paused) 20%, transparent)` | `var(--status-paused)` |
| Unknown | — | Hidden (show only the dot during unknown state) | — |

| Property | Value |
|----------|-------|
| Badge font size | `--text-label` (11px) |
| Badge font weight | 400 |
| Badge padding | `var(--space-1) var(--space-2)` (4px 8px — overrides shadcn's default `2px 6px` to stay on the 4px grid) |
| Badge border-radius | `var(--radius-sm)` (4px) |
| Badge border | `1px solid currentColor` at 30% opacity: `color-mix(in oklch, currentColor 30%, transparent)` |
| Badge flex-shrink | 0 |

**Paused row dimming:** When a monitor has status `paused`, apply `opacity: 0.55` to the ENTIRE row element (dot + name + badge). This is distinct from the text color reduction above — both apply together for layered de-emphasis.

**Source:** 02-CONTEXT.md D-07, D-08

---

## Digest Entry Anatomy

Each digest entry is a single line inside the DIGEST section.

```
marketing-site — down 22 min, recovered 7:34a
api.example.com — still down (1h 12m)
```

| Element | Spec |
|---------|------|
| Entry height | Natural line height (not fixed to 28px — digest entries may wrap on narrow viewports, though truncation is preferred) |
| Entry spacing | `--space-1` (4px) gap between entries |
| Max entries shown | No cap in Phase 2 — show all events since `lastOpenedAt` (the digest section auto-sizes, capped by flex layout) |
| Overflow | Digest section does NOT have a ScrollArea; if many events, they push the separator down and the monitor section gets less height. This is acceptable for Phase 2. |

### Digest Entry Text

| Property | Value |
|----------|-------|
| Font size | `--text-body` (13px) |
| Font weight | 400 (Regular) |
| Color — recovered outage | `--foreground` |
| Color — ongoing ("still down") | `var(--status-down)` — the entire line is rendered in the down color to signal urgency |
| Line height | 1.5 (body line height) |
| Overflow | `white-space: nowrap; text-overflow: ellipsis; overflow: hidden` |

### Digest Entry Format (locked by D-03, D-04, D-05)

Recovered outage:
```
{monitor-name} — down {duration}, recovered {time}
```
Example: `marketing-site — down 22 min, recovered 7:34a`

Ongoing outage (still down):
```
{monitor-name} — still down ({elapsed})
```
Example: `api.example.com — still down (1h 12m)`

**Duration formatting rules:**
- Less than 60 minutes: `N min` (e.g. `22 min`, `5 min`)
- 60 minutes or more: `Nh Nm` (e.g. `1h 12m`, `2h 0m`)
- Recovery time: 12-hour format without leading zero, no minutes if :00 (e.g. `7:34a`, `11:00a`, `2p`)
- Separator: ` — ` (space, em-dash, space) between monitor name and event description

**Ordering:** Most-recent first (D-05). The most recent outage end (or start for ongoing) determines sort order.

---

## Panel States

All four states render inside the inherited `PanelShell` wrapper. The panel card does not unmount or change its outer dimensions between states.

### State 1: Loading (Initial Fetch)

- Replace the two-section layout with the existing `UptimeSkeleton` from `PanelSkeletons.tsx`
- The `UptimeSkeleton` already renders 4 shimmer rows (status-dot circle + bar)
- No label rows, no separator — the skeleton fills `CardContent` fully
- Caption row still present with "Updated just now" and `--status-unknown` dot

No modification to the existing `UptimeSkeleton` needed for the loading state.

### State 2: Data Refresh (Panel already populated, refetch in progress)

Per the inherited motion contract:
- Panel content area fades to 60% opacity (`opacity: 1 → 0.6`, 150ms)
- RefreshIcon in the header spins continuously
- On data arrival, content returns to `opacity: 1` (150ms)
- Both sections remain visible during the fade — no skeleton replacement
- Caption row updates timestamp on completion

### State 3: Error State

**Trigger:** UptimeRobot API returns a non-2xx response, network failure, or server-side exception (D-10: bad key, network error, 5xx).

Replace the two-section layout with a centered error block inside `CardContent`:

```
┌─────────────────────────────────────────────┐
│                                             │
│   [AlertCircle icon 16px, --status-down]    │
│                                             │
│   Could not load UPTIME                     │  ← --text-body, --foreground
│   Check the backend is running, then retry. │  ← --text-label, --muted-foreground
│                                             │
│   [Retry Connection]                        │  ← shadcn Button, variant="outline", size="sm"
│                                             │
└─────────────────────────────────────────────┘
```

| Element | Spec |
|---------|------|
| Layout | `flex-direction: column; align-items: center; justify-content: center; gap: var(--space-2); text-align: center` |
| Error icon | `AlertCircle` from Lucide, 16px, color: `var(--status-down)` |
| Heading copy | "Could not load UPTIME" |
| Heading font | `--text-body` (13px), weight 400 |
| Body copy | "Check the backend is running, then retry." |
| Body font | `--text-label` (11px), color `--muted-foreground` |
| CTA | "Retry Connection" — shadcn `Button`, `variant="outline"`, `size="sm"` |
| CTA accent | On hover: `border-color` and `color` → `var(--primary)` (inherited interactive state) |

Caption row during error: "Updated Nm ago" reflects the last successful fetch timestamp (or "just now" if no prior fetch). Status dot: `--status-down`.

**Source:** 01-UI-SPEC.md § Copywriting Contract (error state copy is locked global copy)

### State 4: Config/Empty — No API Key Configured

**Trigger:** `secrets.json` has no `uptimeRobotApiKey` key present (D-10: no key → config state, not error state).

Replace the two-section layout with a centered config-prompt block:

```
┌─────────────────────────────────────────────┐
│                                             │
│   [Settings2 icon 16px, --muted-foreground] │
│                                             │
│   No API key configured                     │  ← --text-body, --foreground
│   Add your UptimeRobot key to              │  ← --text-label, --muted-foreground
│   ~/.config/dailydash/secrets.json         │  ← monospace, --text-label
│                                             │
└─────────────────────────────────────────────┘
```

| Element | Spec |
|---------|------|
| Layout | `flex-direction: column; align-items: center; justify-content: center; gap: var(--space-2); text-align: center` |
| Icon | `Settings2` from Lucide, 16px, color: `--muted-foreground` |
| Heading copy | "No API key configured" |
| Heading font | `--text-body` (13px), weight 400 |
| Body copy | "Add your UptimeRobot key to" + newline + `~/.config/dailydash/secrets.json` |
| Path font | `font-family: ui-monospace, monospace`, `--text-label` (11px), color `--muted-foreground` |
| CTA | None — this state has no button. The user acts in their filesystem. |

Caption row during config state: no timestamp. Status dot: `--status-unknown`.

### State 5: Empty — Valid Key, Zero Monitors

**Trigger:** API key is valid, call succeeds, but UptimeRobot account has zero monitors configured (D-10).

Replace the two-section layout with:

```
┌─────────────────────────────────────────────┐
│                                             │
│   [Activity icon 16px, --muted-foreground]  │
│                                             │
│   No monitors found                         │  ← --text-body, --foreground
│   Add monitors in your UptimeRobot account  │  ← --text-label, --muted-foreground
│   and they'll appear here automatically.    │
│                                             │
└─────────────────────────────────────────────┘
```

| Element | Spec |
|---------|------|
| Layout | Centered column, `gap: var(--space-2)` |
| Icon | `Activity` from Lucide, 16px, color: `--muted-foreground` |
| Heading copy | "No monitors found" |
| Body copy | "Add monitors in your UptimeRobot account and they'll appear here automatically." |
| Body font | `--text-label` (11px), color `--muted-foreground`, `text-align: center` |

Caption row: timestamp present. Status dot: `--status-unknown`.

### State 6: Populated (Normal State)

The two-section layout renders with live data. Caption row: "Updated Nm ago" with status dot color determined by the MOST SEVERE live monitor status:

| Panel status dot | Condition |
|-----------------|-----------|
| `--status-down` | Any monitor is currently DOWN |
| `--status-paused` | No monitors down, but one or more paused |
| `--status-up` | All monitors are UP |
| `--status-unknown` | Data present but no monitors (edge case; use up) |

The status dot in the caption row is the single overall health signal visible at the bottom of the panel.

---

## Scroll Behavior

| Section | Scroll |
|---------|--------|
| Digest section | No scroll — grows naturally. In Phase 2, there is no cap on digest entries. |
| Monitors section | Uses the inherited `scroll-area` shadcn component wrapping the monitor list. `ScrollArea` fills the remaining flex space (`flex: 1`). Scrollbar is the shadcn default (thin, muted, auto-hide). |

The monitors section scrolls independently within the panel. The digest section and panel header remain fixed.

---

## Section Separator

A `Separator` component (`1px solid var(--border)`) separates the digest section from the monitors section. No additional margin above or below — the `--space-2` padding from each section's container provides the visual breathing room.

```tsx
<Separator style={{ background: 'var(--border)' }} />
```

---

## Icon Selection

| Usage | Lucide Icon | Size | Color |
|-------|------------|------|-------|
| Panel header icon | `Activity` | 16px | `--muted-foreground` |
| Error state | `AlertCircle` | 16px | `var(--status-down)` |
| Config/no-key state | `Settings2` | 16px | `--muted-foreground` |
| Empty/no-monitors state | `Activity` | 16px | `--muted-foreground` |

No new icon imports beyond what Phase 1 already uses. All icons are from `lucide-react`.

---

## Copywriting Contract (Uptime Panel)

Uptime-specific copy strings. Global copy (error state heading/body, caption format) is inherited from `01-UI-SPEC.md § Copywriting Contract` and must not be changed.

| Element | Copy |
|---------|------|
| Panel header name | `UPTIME` (ALL CAPS, inherited rule) |
| Refresh aria-label | `"Refresh UPTIME"` |
| Section label — digest | `SINCE LAST OPEN` |
| Section label — monitors | `MONITORS` |
| Digest clean state | `No outages since you last opened dailydash` |
| Digest ongoing format | `{monitor-name} — still down ({elapsed})` |
| Digest recovered format | `{monitor-name} — down {duration}, recovered {time}` |
| Error heading | `Could not load UPTIME` (inherits global pattern) |
| Error body | `Check the backend is running, then retry.` (global, locked) |
| Error CTA | `Retry Connection` (global, locked) |
| Config state heading | `No API key configured` |
| Config state body | `Add your UptimeRobot key to` + `~/.config/dailydash/secrets.json` |
| Empty state heading | `No monitors found` |
| Empty state body | `Add monitors in your UptimeRobot account and they'll appear here automatically.` |
| Status dot aria-label | `Status: up` / `Status: down` / `Status: paused` / `Status: unknown` |
| Monitor row aria-label | `{monitor-name}, status: {status}` (applied to the `<li>` element) |
| Caption — last updated | `Updated {N}m ago` / `Updated just now` (global, locked) |

**Voice:** Terse and factual (inherited). No "Oops", no exclamation points, no anthropomorphic copy.

**Digest clean state note:** The exact phrase `No outages since you last opened dailydash` is locked by roadmap SC #2. Do not paraphrase it.

**Source:** 02-CONTEXT.md D-03, D-04, D-05; 01-UI-SPEC.md § Copywriting Contract

---

## Monitor Ordering (Visual Contract)

Monitors render in this order, top to bottom (D-06):

1. All DOWN monitors (in UptimeRobot configured order within this group)
2. All PAUSED monitors (in UptimeRobot configured order within this group) — dimmed per D-07
3. All UP monitors (in UptimeRobot configured order within this group)

This order is applied by the backend before sending data to the client (not a frontend sort). The frontend renders the list in the order received.

---

## Digest Ordering (Visual Contract)

Digest entries render most-recent-first (D-05). "Most recent" = the end-time of the event (recovery timestamp for recovered outages; current time for ongoing outages). The backend computes this order; the frontend renders in received order.

---

## Polling and Refresh (Visual Contracts Only)

| Behavior | Spec |
|----------|------|
| Auto-poll interval | 60 seconds (TanStack Query `refetchInterval: 60_000`) |
| Manual refresh | Clicking the header RefreshIcon triggers immediate refetch; icon enters spin state (inherited motion contract) |
| Refresh during error | Same manual trigger; on success, transitions from error state to populated state |
| Caption timestamp | Updates every refetch completion; uses relative format |

The polling implementation (TanStack Query hook shape, route) is Claude's discretion (02-CONTEXT.md). This spec covers only the visual contract.

---

## Accessibility (Uptime-Specific Additions)

Inherits all rules from `01-UI-SPEC.md § Accessibility Baseline`. Additions specific to the uptime panel:

| Rule | Requirement |
|------|-------------|
| Monitor list | Render as `<ul role="list">` with each row as `<li>` |
| Monitor row | `aria-label="{monitor-name}, status: {status}"` on the `<li>` |
| Digest list | Render as `<ul role="list">` with each entry as `<li>` |
| Digest clean state | Render as a `<p>` element, not a list item |
| Section labels | Render as `<p>` with `aria-hidden="false"` (they are descriptive, not decorative) |
| Status badge | `aria-hidden="true"` — the `<li>` aria-label already communicates status |
| Status dot in monitor row | `aria-hidden="true"` — the `<li>` aria-label already communicates status |
| Status dot in caption row | `aria-label="Panel status: {up/down/paused/unknown}"` |
| Scroll area | `aria-label="Monitor list"` on the scroll area wrapper |

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official (`https://ui.shadcn.com`) | `scroll-area`, `separator`, `badge`, `button` (all installed in Phase 1) | Not required — official registry |

No third-party registries are used in Phase 2. No new components are added — Phase 1 installed all required shadcn components.

---

## Pre-population Audit

| Decision | Source | Status |
|----------|--------|--------|
| Digest = one line per outage, duration prominent | 02-CONTEXT.md D-03 | Locked — used as digest entry format spec |
| Ongoing outages flagged "still down" with elapsed | 02-CONTEXT.md D-04 | Locked — ongoing entry format, red text |
| Digest most-recent-first; clean state copy locked | 02-CONTEXT.md D-05 | Locked — ordering and copy |
| Monitor order: down → paused → up | 02-CONTEXT.md D-06 | Locked — backend sorts, frontend renders |
| Paused rows dimmed (opacity 0.55) + amber badge | 02-CONTEXT.md D-07 | Locked — paused row styling |
| Status colors = Phase 1 `--status-*` tokens | 02-CONTEXT.md D-08 | Locked — no new colors |
| Auto-poll 60s, manual refresh, caption timestamp | 02-CONTEXT.md D-09 | Locked — polling contract |
| No key → config state; API fail → error state; zero monitors → empty state | 02-CONTEXT.md D-10 | Locked — 3 distinct empty/error paths |
| No Recharts / sparklines / 7-day % badge | 02-CONTEXT.md Deferred | Locked deferred — not designed |
| Digest at top, monitors below | 02-CONTEXT.md Specific Ideas (briefing metaphor) | Decided here — briefing-first layout |
| Digest section flex: 0 0 auto; monitors: flex: 1 | Derived from layout constraint | Decided here — natural vertical split |
| Section labels: --text-label, ALL CAPS, --muted-foreground | Inherited from 01-UI-SPEC typography and panel shell conventions | Consistent with header aesthetic |
| Panel header icon: Activity | Claude's discretion | Activity icon is the correct semantic match for "uptime monitoring" |

No unresolved questions. All design contract decisions are pre-populated from locked upstream artifacts and locked context decisions.

---

## Checker Sign-Off

- [ ] Dimension 1 Copywriting: PASS
- [ ] Dimension 2 Visuals: PASS
- [ ] Dimension 3 Color: PASS
- [ ] Dimension 4 Typography: PASS
- [ ] Dimension 5 Spacing: PASS
- [ ] Dimension 6 Registry Safety: PASS

**Approval:** pending
