---
phase: 4
slug: google-oauth-email-calendar
status: approved
shadcn_initialized: true
preset: inherited from Phase 1
created: 2026-06-17
reviewed_at: 2026-06-17
---

# Phase 4 — UI Design Contract: Google OAuth + Email + Calendar

> Visual and interaction contract for Phase 4: Google OAuth + Email + Calendar.
> This is a PANEL-SCOPE spec. It inherits the global design system from Phase 1 (`01-UI-SPEC.md`) without modification. Do NOT re-implement color tokens, spacing scale, typography, radius, shadow, or the panel shell anatomy — reference `01-UI-SPEC.md` for those. This document specifies ONLY what is new and specific to the Email panel, Calendar panel, and the shared OAuth connect/reconnect states.

**Inherits from:** `.planning/phases/01-foundation-design-system/01-UI-SPEC.md`

---

## Design System

| Property | Value |
|----------|-------|
| Tool | shadcn/ui (already initialized in Phase 1) |
| Preset | Inherited — no re-init |
| New components added this phase | `popover`, `command` — required for the Gmail label picker (D-05). Not installed in Phase 1. See Registry Safety. |
| Icon library | Lucide React (inherited) |
| Font | Inter (inherited) |
| Styling approach | Tailwind v4 CSS-variable tokens (inherited) |
| Animation library | Framer Motion 12.x (inherited) |
| Chart library | None — not needed for email/calendar panels |

**Source:** CLAUDE.md § Recommended Stack; 04-CONTEXT.md § Stack

---

## Guiding Metaphor for These Panels

**"Triage board + appointment card."** The Email panel is a morning inbox sweep — unread messages surfaced for one-tap action (archive, read, label), sender and subject dominant, snippet subordinate. The Calendar panel is a day-at-a-glance card — events ordered chronologically, the in-progress event subtly highlighted. Both panels share the mission-control aesthetic: dense, terse, actionable over decorative.

**Source:** 04-CONTEXT.md D-03, D-08, D-09; 01-UI-SPEC Guiding Metaphor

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
| Shimmer skeleton animation (`EmailSkeleton`, `CalendarSkeleton` in `PanelSkeletons.tsx`) | 01-UI-SPEC § Loading States: Shimmer Skeleton |
| Accessibility baseline (contrast, focus ring, reduced motion, ARIA) | 01-UI-SPEC § Accessibility Baseline |
| Radius and shadow tokens | 01-UI-SPEC § Radius + Shadow |
| Bento grid slots: Email = col 2 row span 2; Calendar = col 3 row 2 | 01-UI-SPEC § Layout: Bento Grid |
| Error state pattern (`ErrorBlock`, `Retry Connection`) | 01-UI-SPEC § Copywriting Contract |
| Stagger index: Email = 1, Calendar = 5 | 01-UI-SPEC § Motion Language |

---

## Shared: OAuth Connect and Reconnect States

Both the Email panel and Calendar panel share two special states that appear before and after authentication. These states render inside each panel's inherited `PanelShell` wrapper — the panel card does not unmount between states.

### Connect State (pre-auth empty state, D-01)

**Trigger:** No Google OAuth tokens exist for this user. Shown in BOTH the Email panel and Calendar panel simultaneously until the user completes OAuth.

The single connect flow authorizes both Gmail modify and Calendar read scopes (one consent, both panels). After connect, both panels leave the connect state.

```
┌─────────────────────────────────────────────┐
│                                             │
│   [Mail / Calendar icon 16px,               │
│    --muted-foreground]                      │
│                                             │
│   Connect Google to see your email          │  ← Email panel variant
│   Connect Google to see your calendar       │  ← Calendar panel variant
│                                             │
│   [Connect Google]                          │  ← Button, variant="default" (primary)
│                                             │
└─────────────────────────────────────────────┘
```

| Element | Spec |
|---------|------|
| Layout | `flex-direction: column; align-items: center; justify-content: center; gap: var(--space-2); text-align: center; height: 100%` |
| Icon | Email panel: `Mail` from Lucide, 16px, `--muted-foreground`. Calendar panel: `Calendar` from Lucide, 16px, `--muted-foreground`. |
| Heading copy (Email) | "Connect Google to see your email" |
| Heading copy (Calendar) | "Connect Google to see your calendar" |
| Heading font | `--text-body` (13px), weight 400, `--foreground` |
| CTA | "Connect Google" — shadcn `Button`, `variant="default"` (uses `--primary` background), `size="sm"` |
| CTA behavior | Opens the OAuth flow by navigating to `/api/auth/google` (backend redirects to Google consent screen in the same tab). No new popup window. |
| Caption row | No timestamp. Status dot: `--status-unknown`. |

**Source:** 04-CONTEXT.md D-01

### Reconnect State (token failure error state, D-02)

**Trigger:** Stored OAuth tokens fail validation, the refresh token is expired or revoked, or the Gmail/Calendar API returns a 401. The affected panel shows this state; the other panel and all other dashboard panels continue operating normally.

```
┌─────────────────────────────────────────────┐
│                                             │
│   [AlertCircle 16px, --status-down]         │
│                                             │
│   Google account disconnected               │
│   Your session expired or access was        │
│   revoked. Reconnect to continue.           │
│                                             │
│   [Reconnect Google]                        │  ← Button, variant="outline", size="sm"
│                                             │
└─────────────────────────────────────────────┘
```

| Element | Spec |
|---------|------|
| Layout | `flex-direction: column; align-items: center; justify-content: center; gap: var(--space-2); text-align: center; height: 100%` |
| Icon | `AlertCircle` from Lucide, 16px, `var(--status-down)` |
| Heading copy | "Google account disconnected" |
| Heading font | `--text-body` (13px), weight 400, `--foreground` |
| Body copy | "Your session expired or access was revoked. Reconnect to continue." |
| Body font | `--text-label` (11px), `--muted-foreground` |
| CTA | "Reconnect Google" — shadcn `Button`, `variant="outline"`, `size="sm"`. On hover: `border-color` and `color` → `var(--primary)` (inherited interactive state). |
| CTA behavior | Navigates to `/api/auth/google` (same flow as Connect, re-grants consent). |
| Caption row | Last successful timestamp if available, otherwise no timestamp. Status dot: `--status-down`. |

**Source:** 04-CONTEXT.md D-02

---

## Panel A: Email Panel

### Layout

The Email panel occupies a 1-column × 2-row bento slot (col 2, tallest slot). Its `CardContent` is a scrollable list of email rows, with the unread count shown in the panel header.

```
┌──────────────────────────────────────────────────────┐
│  [Mail 16px]  EMAIL                 [N]  [RefreshIcon]│  ← CardHeader: badge N = unread count
├──────────────────────────────────────────────────────┤
│  ┌────────────────────────────────────────────────┐  │
│  │  [●] Ben Torio                     9:32 AM     │  │  ← email row (48px — two-line)
│  │      Re: Dashboard design review               │  │
│  │      [Archive]  [Mark read]  [Label ▾]         │  │  ← hover-reveal action cluster
│  ├──────────────────────────────────────────────  │  │  ← row separator
│  │  [●] GitHub                        8:15 AM     │  │  ← unread row
│  │      [Notification] PR #42 approved            │  │
│  ├──────────────────────────────────────────────  │  │
│  │      Stripe                        Yesterday   │  │  ← read row (no dot)
│  │      Your invoice is ready to view             │  │
│  │  ← ScrollArea wraps full list ─────────────── │  │
│  └────────────────────────────────────────────────┘  │
│  ~25 shown · N unread total         [dot]            │  ← Caption row
└──────────────────────────────────────────────────────┘
```

**CardContent layout:** `display: flex; flex-direction: column; height: 100%; overflow: hidden`
- ScrollArea wrapping email list: `flex: 1 1 0; min-height: 0`

### Unread Count in Header (D-08, EM-02)

The unread count is displayed in the `PanelShell` header, between the panel name and the refresh icon. It is a shadcn `Badge` showing the true unread total (not the capped 25).

| Element | Spec |
|---------|------|
| Component | shadcn `Badge` |
| Value | True unread count from Gmail API (independent of the 25-row cap) |
| Background | `color-mix(in oklch, var(--primary) 20%, transparent)` |
| Text color | `var(--primary)` |
| Font size | `--text-label` (11px) |
| Font weight | 400 |
| Padding | `var(--space-1) var(--space-2)` (4px 8px) |
| Border-radius | `var(--radius-sm)` (4px) |
| Border | `1px solid color-mix(in oklch, var(--primary) 30%, transparent)` |
| Position | Right of the `h2` panel name, left of the refresh icon button |
| Visibility | Shown only when count > 0. Hidden when count is 0 or during loading/error/connect states. |
| ARIA | `aria-label="{N} unread emails"` |
| Flex-shrink | 0 |

**Implementation note:** The `PanelShell` component currently does not support a header badge slot. The `EmailPanel` component will manage its own `PanelShell` and render the badge in the header row directly (same pattern as `UptimePanel`, `AgentsPanel`, `ProjectNotesPanel` which each manage their own `PanelShell` with live props).

**Source:** 04-CONTEXT.md D-08; EM-02

### Email Row Anatomy

Each email entry is a two-line row inside the scrollable list.

```
[●]  [sender-name]              [time]
     [subject-line]
     [action cluster — hover/focus reveal]
```

**Base row height:** 48px (two text lines). When the action cluster is revealed on hover/focus, the row expands to accommodate the action buttons — the row does NOT maintain a fixed height when actions are visible. The expansion pushes the rows below it down within the scroll area (no layout jump outside the scroll region).

**Row padding:** 0 (ScrollArea's `--space-2` padding provides horizontal breathing room; `--space-1` (4px) vertical padding on each row via `padding: var(--space-1) 0`).

**Row gap between items:** `--space-1` (4px).

**Row separator:** A `1px solid var(--border)` line between rows — use `Separator` component.

**Hover state (row background):** background → `--accent`, transition 120ms ease-out, `border-radius: var(--radius-sm)`. Applied to the full row container.

**Cursor:** `default` (click on the row itself has no action in Phase 4 — emails open in Gmail, not in the panel).

#### Unread Indicator Dot

| Property | Value |
|----------|-------|
| Size | 6px × 6px |
| Shape | `border-radius: var(--radius-full)` (circle) |
| Color | `var(--primary)` (blue/indigo — distinct from status colors) |
| Position | Left-aligned, vertically centered on the first line of the row |
| Flex shrink | 0 |
| Visibility | Shown ONLY for unread emails. Hidden (replaced with equal-width transparent spacer) for read emails so sender name aligns consistently. |
| ARIA | `aria-hidden="true"` — unread state communicated via row `aria-label` |

#### Sender Name

| Property | Value |
|----------|-------|
| Font size | `--text-body` (13px) |
| Font weight | **600 (Semibold) for unread, 400 (Regular) for read** — this is the primary unread emphasis signal |
| Color | `--foreground` for unread; `--muted-foreground` for read |
| Overflow | `text-overflow: ellipsis; overflow: hidden; white-space: nowrap` |
| Flex | `1 1 0` (takes available space, truncates) |
| Display | Inline-flex with the time chip (same line) |

#### Time Chip

| Property | Value |
|----------|-------|
| Font size | `--text-label` (11px) |
| Font weight | 400 (Regular) |
| Color | `--muted-foreground` |
| Format | Today's emails: 12-hour time, e.g. `9:32 AM`. Previous days: `Yesterday`, `Mon`, `Jun 12`. No year shown unless > 12 months old. |
| Position | Right-aligned on the sender line, `flex-shrink: 0` |

#### Subject Line

| Property | Value |
|----------|-------|
| Font size | `--text-body` (13px) |
| Font weight | 400 (Regular) |
| Color | `--foreground` for unread; `--muted-foreground` for read |
| Overflow | `text-overflow: ellipsis; overflow: hidden; white-space: nowrap` |
| Left indent | Aligns under the sender name (offset past the unread-dot + `--space-2` gap) |
| Max lines | 1 (single line — subject only, no snippet body text in Phase 4) |

**Note on snippet:** REQUIREMENTS.md EM-01 requires "sender, subject, and snippet." The snippet (email preview text) is the first sentence of the email body. It renders on the same line as the subject, separated by ` — ` (em-dash with spaces), in `--muted-foreground` at `--text-label` (11px), truncated to fill the remaining line width after the subject. If the subject alone fills the line, the snippet is hidden.

Subject + snippet on one line:
```
Re: Dashboard design review — Let me know what you think about…
```

| Element | Spec |
|---------|------|
| Subject portion | `--text-body` (13px), `--foreground` (unread) or `--muted-foreground` (read), weight 400 |
| Separator | ` — ` at `--text-label` (11px), `--muted-foreground` |
| Snippet portion | `--text-label` (11px), `--muted-foreground`, weight 400 |
| Combined overflow | The whole line uses `text-overflow: ellipsis; overflow: hidden; white-space: nowrap` |

#### Action Cluster (Hover/Focus Reveal, D-03)

The three triage actions — Archive, Mark Read, Label — are **hidden by default** and revealed on `hover` (mouse) and `focus-within` (keyboard). This keeps the list clean during scanning.

**Reveal mechanism:** The action cluster is a row rendered below the subject line, `height: 0; overflow: hidden; opacity: 0` by default. On `hover` and `focus-within` of the email row container: `height: auto; opacity: 1`, transition `opacity 120ms ease-out`. The height change is not animated (to avoid layout jank with the scroll area).

**Alternative for accessibility:** The actions must also be reachable via keyboard Tab — the row must be `focus-within` sensitive so tabbing into an action button reveals the cluster before the button receives focus.

```
[Archive ▣]  [Mark read ▣]  [Label ▾ ▣]
```

| Property | Value |
|----------|-------|
| Layout | `display: flex; gap: var(--space-1); padding-top: var(--space-1); padding-bottom: var(--space-1)` |
| Left indent | Aligns under sender name (offset past the unread-dot + `--space-2` gap) |

**Archive button:**

| Property | Value |
|---------|------|
| Component | shadcn `Button`, `variant="ghost"`, `size="sm"` |
| Label | "Archive" (text label, not icon-only) |
| Icon | `Archive` from Lucide, 12px, to the left of the label |
| Font size | `--text-label` (11px) |
| Height | 24px (below the 28px row height — compact action row) |
| Color | `--muted-foreground` default; `--foreground` on hover |
| Behavior | Optimistic: row immediately disappears from the list (D-04). On API failure: row reappears with an inline toast-free error (see Error handling below). |
| ARIA | `aria-label="Archive email from {sender}"` |

**Mark Read button:**

| Property | Value |
|---------|------|
| Component | shadcn `Button`, `variant="ghost"`, `size="sm"` |
| Label | "Mark read" (shown for unread emails only) |
| Icon | `MailOpen` from Lucide, 12px, to the left of the label |
| Font size | `--text-label` (11px) |
| Height | 24px |
| Color | `--muted-foreground` default; `--foreground` on hover |
| Behavior | Optimistic: email row transitions from unread emphasis (semibold sender, dot) to read styling (regular sender, no dot), unread count decrements (D-04). On API failure: row reverts. |
| Visibility | Hidden for emails already read (read emails can appear if they were read after the last fetch). |
| ARIA | `aria-label="Mark email from {sender} as read"` |

**Label button (D-05):**

| Property | Value |
|---------|------|
| Component | shadcn `Button`, `variant="ghost"`, `size="sm"`, with a `Popover`+`Command` label picker |
| Label | "Label" |
| Icon | `Tag` from Lucide, 12px, to the left of the label |
| Trailing icon | `ChevronDown` from Lucide, 10px, to the right of the label |
| Font size | `--text-label` (11px) |
| Height | 24px |
| Behavior | Clicking opens a `Popover` containing a `Command` (shadcn combobox pattern) with all of the user's Gmail labels, searchable. Selecting a label applies it immediately (D-06, no confirm). |
| ARIA | `aria-label="Apply label to email from {sender}"` |

**Source:** 04-CONTEXT.md D-03, D-04, D-05, D-06

#### Label Picker Popover (D-05)

The label picker uses the shadcn `Popover` + `Command` pattern (combobox). These are NEW components — not installed in Phase 1.

```
┌─────────────────────────────────────────┐
│  [Search labels...              🔍]     │  ← Command input
├─────────────────────────────────────────┤
│  Inbox                                  │
│  Personal                               │
│  Work                                   │
│  To Do                                  │
│  Newsletters                            │
│  …                                      │
└─────────────────────────────────────────┘
```

| Property | Value |
|----------|-------|
| Component | `Popover` + `PopoverTrigger` + `PopoverContent` containing `Command` + `CommandInput` + `CommandList` + `CommandItem` |
| Popover width | `200px` |
| Popover position | `side="bottom"`, `align="start"` (opens below the Label button, left-aligned) |
| Popover background | `var(--popover)` |
| Popover border | `1px solid var(--border)` |
| Popover shadow | `var(--shadow-elevated)` |
| Popover border-radius | `var(--radius)` (8px) |
| Command input placeholder | "Search labels…" |
| Command input font | `--text-body` (13px) |
| Label item height | 28px |
| Label item font | `--text-body` (13px), `--foreground` |
| Label item hover | background → `--accent` |
| Label item selected | Checkmark icon (`Check` from Lucide, 12px, `var(--primary)`) to the left; label already applied shows the check. |
| Empty state | "No labels found." at `--text-label`, `--muted-foreground` |
| On select | Apply label via mutation (optimistic, D-04 pattern); popover closes automatically. |

**Source:** 04-CONTEXT.md D-05; shadcn Combobox pattern

#### Optimistic Update and Rollback (D-04)

| Action | Optimistic behavior | Rollback on failure |
|--------|-------------------|---------------------|
| Archive | Row removes from list instantly | Row reappears; row background flashes `color-mix(in oklch, var(--status-down) 15%, transparent)` for 1s |
| Mark read | Row transitions to read styling instantly; unread count decrements | Row reverts to unread styling; count reverts |
| Apply label | Popover closes, no visible row change (label is not shown in rows) | No visual change needed (label was never visible) |

**Error feedback on rollback:** No toast. The row background flash (Archive/Mark read) is the only error signal. This is consistent with D-06 (no undo toast). The flash color is `--status-down` at 15% opacity, `border-radius: var(--radius-sm)`, 1s duration CSS `@keyframes`.

**Source:** 04-CONTEXT.md D-04, D-06

#### Email Row: Read vs Unread Visual Summary

| Property | Unread | Read |
|----------|--------|------|
| Unread dot | `var(--primary)`, 6px circle, visible | Hidden (transparent spacer, same width) |
| Sender font-weight | 600 (Semibold) | 400 (Regular) |
| Sender color | `--foreground` | `--muted-foreground` |
| Subject color | `--foreground` | `--muted-foreground` |
| Row opacity | 1.0 | 0.85 (`opacity: 0.85` on the full row) |

**Source:** 04-CONTEXT.md D-08; standard email client convention

### Email List Scope and Overflow (D-08)

| Property | Value |
|----------|-------|
| Count cap | ~25 emails rendered (newest first). If the true unread count exceeds 25, a footer line appears at the bottom of the scroll area. |
| Footer overflow indicator | Single line at bottom of scroll area: "Showing 25 of {N} unread — open Gmail to see all" |
| Footer font | `--text-label` (11px), `--muted-foreground`, `text-align: center` |
| Footer visibility | Only when true unread count > 25 |
| Sort order | Newest first (by `internalDate` from Gmail API) |

**Source:** 04-CONTEXT.md D-08

### Email Panel: Caption Row

| Element | Value |
|---------|-------|
| Left text | "~25 shown · {N} unread total" (only when rendered count is capped). "Updated Nm ago" when showing all messages (count ≤ 25). |
| Status dot | `--primary` (blue) when unread count > 0; `--status-unknown` (muted) when unread count = 0 |

**Rationale for blue dot:** The Email panel has no up/down health semantics. Unread mail is not an error state — it is a work state. `--primary` signals "attention: there is work here" without implying failure.

### Email Panel: Full State Inventory

All states render inside the inherited `PanelShell` wrapper. The panel card does not unmount between states.

#### State 1: Loading (Initial Fetch)

Replace the email list with the existing `EmailSkeleton` from `PanelSkeletons.tsx`:
- 4 two-line shimmer rows (sender bar + subject bar)
- Full `CardContent` height
- No unread count badge in header (hidden during loading)
- Caption row: "Updated just now", `--status-unknown` dot

No modification to `EmailSkeleton` needed.

#### State 2: Data Refresh (Panel Already Populated, Refetch in Progress)

Per inherited motion contract:
- Panel content area fades to 60% opacity (`opacity: 1 → 0.6`, 150ms)
- RefreshIcon in header spins
- On data arrival, content returns to `opacity: 1` (150ms)
- Email list stays visible during fade; no skeleton replacement
- Unread count badge stays visible during refresh

#### State 3: Connect State (Pre-auth)

Shared OAuth connect state — see "Shared: OAuth Connect and Reconnect States" above.
Uses `Mail` icon. Heading: "Connect Google to see your email".
No unread count badge in header.

#### State 4: Reconnect State (Token Failure)

Shared OAuth reconnect state — see "Shared: OAuth Connect and Reconnect States" above.
No unread count badge in header. Status dot: `--status-down`.

#### State 5: Error State (API Failure, Non-auth)

**Trigger:** Gmail API returns a non-2xx error that is NOT a 401 (general API failure, network error, backend exception).

```
[AlertCircle 16px, --status-down]
Could not load EMAIL
Check the backend is running, then retry.
[Retry Connection]  ← Button variant="outline" size="sm"
```

Caption row: last successful timestamp. Status dot: `--status-down`.

#### State 6: Empty State (Authenticated, Zero Unread)

**Trigger:** OAuth tokens are valid, Gmail API call succeeds, but the inbox has zero unread messages.

```
[MailOpen 16px, --muted-foreground]
Inbox is clear
No unread emails right now.
```

| Element | Spec |
|---------|------|
| Layout | Centered column, `gap: var(--space-2)`, `text-align: center`, `height: 100%` |
| Icon | `MailOpen` from Lucide, 16px, `--muted-foreground` |
| Heading copy | "Inbox is clear" |
| Heading font | `--text-body` (13px), weight 400, `--foreground` |
| Body copy | "No unread emails right now." |
| Body font | `--text-label` (11px), `--muted-foreground` |

Unread count badge: hidden (count = 0). Caption row: "Updated Nm ago". Status dot: `--status-unknown`.

#### State 7: Populated (Normal State)

ScrollArea with email rows renders with live data. Unread count badge visible. Caption row per logic above.

---

## Panel B: Calendar Panel

### Layout

The Calendar panel occupies a 1-column × 1-row bento slot (col 3, row 2). Its `CardContent` is a compact scrollable list of event rows for today.

```
┌──────────────────────────────────────────────────────┐
│  [Calendar 16px]  CALENDAR             [RefreshIcon] │  ← PanelShell CardHeader (inherited)
├──────────────────────────────────────────────────────┤
│  ┌─ ALL DAY (if any) ───────────────────────────┐   │
│  │  [●] Company holiday                         │   │  ← all-day event row (28px)
│  ├──────────────────────────────────────────────┤   │
│  │  [9:00 AM]  Weekly standup                   │   │  ← timed event row (28px), past
│  │  [10:30 AM] Design review      [IN PROGRESS] │   │  ← in-progress event (highlighted)
│  │  [2:00 PM]  1:1 with Alex                    │   │  ← timed event, upcoming
│  │  ← ScrollArea wraps full list ─────────────  │   │
│  └─────────────────────────────────────────────┘    │
│  Updated 10m ago                            [dot]   │  ← PanelShell caption row (inherited)
└──────────────────────────────────────────────────────┘
```

**CardContent layout:** `display: flex; flex-direction: column; height: 100%; overflow: hidden`
- All-day section (if any all-day events): `flex: 0 0 auto`
- Separator between all-day and timed (if both sections exist): `flex: 0 0 1px`
- ScrollArea wrapping timed event list: `flex: 1 1 0; min-height: 0`

### Event Ordering (D-09)

1. **All-day events** — pinned at the top, above the separator. Declined all-day events hidden.
2. **Timed events** — chronological order by start time. Declined events hidden.

"Today" = local midnight-to-midnight (`new Date().toLocaleDateString()` boundary). Events from other days are not shown.

**Source:** 04-CONTEXT.md D-09

### All-Day Event Row Anatomy

All-day events have no time chip. They use a small circle indicator instead.

```
[●]  [event-title]
```

| Element | Spec |
|---------|------|
| Row height | 28px (compact density rule) |
| Row gap between items | `--space-1` (4px) |
| Circle indicator | 6px × 6px, `border-radius: var(--radius-full)`, `var(--primary)` color |
| Gap after circle | `var(--space-2)` (8px) |
| Title font | `--text-body` (13px), weight 400, `--foreground` |
| Overflow | `text-overflow: ellipsis; overflow: hidden; white-space: nowrap` |
| Hover state | background → `--accent`, transition 120ms ease-out, `border-radius: var(--radius-sm)` |
| Cursor | Default (no click action) |
| ARIA | Row `<li>` `aria-label="{title}, all day"` |

**Section label above all-day events (when at least one exists):**

| Property | Value |
|----------|-------|
| Label text | `ALL DAY` |
| Font size | `--text-label` (11px) |
| Font weight | 400 (Regular) |
| Color | `--muted-foreground` |
| Letter spacing | `0.06em` |
| Text transform | `uppercase` |
| Row height | 20px |
| Bottom margin below label | `var(--space-1)` (4px) |

If no all-day events exist, this section label and the separator below it are omitted entirely.

### Timed Event Row Anatomy

```
[time-chip]  [event-title]  [IN PROGRESS?]
```

| Element | Spec |
|---------|------|
| Row height | 28px (compact density rule) |
| Row gap between items | `--space-2` (8px) |
| Hover state | background → `--accent`, transition 120ms ease-out, `border-radius: var(--radius-sm)` |
| Cursor | Default (no click action) |
| ARIA | Row `<li>` `aria-label="{time}, {title}{, in progress if applicable}"` |

#### Time Chip (D-10)

| Property | Value |
|----------|-------|
| Format | 12-hour, no leading zero, e.g. `9:00 AM`, `10:30 AM`, `2:00 PM`. Use `date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })`. |
| Font size | `--text-label` (11px) |
| Font weight | 400 (Regular) |
| Color | `--muted-foreground` for past/upcoming; `--foreground` for in-progress |
| Width | Fixed `52px` — all time chips are the same width so event titles align (accounts for widest label "12:00 PM") |
| Flex shrink | 0 |
| Background | None (transparent) |

**Source:** 04-CONTEXT.md D-10

#### Event Title

| Property | Value |
|----------|-------|
| Font size | `--text-body` (13px) |
| Font weight | 400 (Regular) for past/upcoming; 600 (Semibold) for in-progress |
| Color | `--muted-foreground` for past events; `--foreground` for upcoming and in-progress |
| Overflow | `text-overflow: ellipsis; overflow: hidden; white-space: nowrap` |
| Flex | `1 1 0` |

**Past event definition:** A timed event whose `end` time has passed the current local time. Past events are still shown (they provide context for the day) but rendered at reduced emphasis.

#### In-Progress Event Highlight

An event is "in progress" when the current local time is between its `start` and `end` times.

```
[10:30 AM]  Design review      [IN PROGRESS]
```

| Property | Value |
|----------|-------|
| Row background | `color-mix(in oklch, var(--primary) 10%, transparent)` — subtle blue tint on the full row |
| Row border-radius | `var(--radius-sm)` (4px) |
| Row border-left | `2px solid var(--primary)` — left accent bar to make it unmissable |
| Time chip color | `--foreground` (elevated from muted) |
| Title font-weight | 600 (Semibold) |
| Title color | `--foreground` |
| Badge | `IN PROGRESS` — shadcn `Badge`, background `color-mix(in oklch, var(--primary) 20%, transparent)`, text `var(--primary)`, `--text-label` (11px), padding `var(--space-1) var(--space-2)`, `border-radius: var(--radius-sm)`, border `1px solid color-mix(in oklch, var(--primary) 30%, transparent)` |
| Badge position | Right-aligned, `flex-shrink: 0` |
| Badge aria | `aria-hidden="true"` — the `<li>` aria-label communicates "in progress" |

The in-progress highlight is computed client-side on each render (no server-side flag). Re-evaluation: TanStack Query's `refetchInterval` (10 min) is sufficient — the highlight will update when the panel re-renders after any state change or refetch.

**Source:** 04-CONTEXT.md § Claude's Discretion (in-progress event highlight)

### Calendar Panel Separator (All-day / Timed)

When both all-day and timed events exist, a `Separator` component (`1px solid var(--border)`) separates the two sections. `margin: var(--space-1) 0` (4px above and below).

### Calendar Panel: Caption Row

| Element | Value |
|---------|-------|
| Left text | "Updated Nm ago" / "Updated just now" (global format) |
| Status dot | `--primary` (blue) when one or more events exist for today; `--status-unknown` when no events |

**Rationale:** Calendar data has no health semantics. Blue signals "there is calendar data." Muted signals "nothing today" (empty day).

### Calendar Panel: Full State Inventory

All states render inside the inherited `PanelShell` wrapper. The panel card does not unmount between states.

#### State 1: Loading (Initial Fetch)

Replace the event list with the existing `CalendarSkeleton` from `PanelSkeletons.tsx`:
- 3 shimmer rows: `[44px time chip] [title bar]`
- Full `CardContent` height
- Caption row: "Updated just now", `--status-unknown` dot

No modification to `CalendarSkeleton` needed.

#### State 2: Data Refresh (Panel Already Populated, Refetch in Progress)

Per inherited motion contract:
- Panel content area fades to 60% opacity (`opacity: 1 → 0.6`, 150ms)
- RefreshIcon in header spins
- On data arrival, content returns to `opacity: 1` (150ms)

#### State 3: Connect State (Pre-auth)

Shared OAuth connect state — see "Shared: OAuth Connect and Reconnect States" above.
Uses `Calendar` icon. Heading: "Connect Google to see your calendar".

#### State 4: Reconnect State (Token Failure)

Shared OAuth reconnect state. Status dot: `--status-down`.

#### State 5: Error State (API Failure, Non-auth)

```
[AlertCircle 16px, --status-down]
Could not load CALENDAR
Check the backend is running, then retry.
[Retry Connection]  ← Button variant="outline" size="sm"
```

Caption row: last successful timestamp. Status dot: `--status-down`.

#### State 6: Empty State (Authenticated, No Events Today)

**Trigger:** OAuth tokens valid, Calendar API call succeeds, but no events exist for today's local date (after filtering declined events, D-09).

```
[CalendarOff 16px, --muted-foreground]
No events today
Your calendar is clear.
```

| Element | Spec |
|---------|------|
| Layout | Centered column, `gap: var(--space-2)`, `text-align: center`, `height: 100%` |
| Icon | `CalendarOff` from Lucide, 16px, `--muted-foreground` |
| Heading copy | "No events today" |
| Heading font | `--text-body` (13px), weight 400, `--foreground` |
| Body copy | "Your calendar is clear." |
| Body font | `--text-label` (11px), `--muted-foreground` |

Caption row: "Updated Nm ago". Status dot: `--status-unknown`.

#### State 7: Populated (Normal State)

All-day section (if any) + separator (if any) + timed event ScrollArea renders with live data. Caption row: "Updated Nm ago". Status dot per logic above.

---

## Icon Selection

| Usage | Lucide Icon | Size | Color |
|-------|------------|------|-------|
| Email panel header | `Mail` | 16px | `--muted-foreground` |
| Email connect/reconnect state (shared, email variant) | `Mail` | 16px | `--muted-foreground` |
| Email empty state (inbox clear) | `MailOpen` | 16px | `--muted-foreground` |
| Email error state | `AlertCircle` | 16px | `var(--status-down)` |
| Email archive action button | `Archive` | 12px | (inherits button color) |
| Email mark-read action button | `MailOpen` | 12px | (inherits button color) |
| Email label action button | `Tag` | 12px | (inherits button color) |
| Email label button trailing | `ChevronDown` | 10px | (inherits button color) |
| Label picker selected checkmark | `Check` | 12px | `var(--primary)` |
| Calendar panel header | `Calendar` | 16px | `--muted-foreground` |
| Calendar connect/reconnect state (shared, calendar variant) | `Calendar` | 16px | `--muted-foreground` |
| Calendar empty state (no events) | `CalendarOff` | 16px | `--muted-foreground` |
| Calendar error state | `AlertCircle` | 16px | `var(--status-down)` |
| Reconnect state (both panels) | `AlertCircle` | 16px | `var(--status-down)` |

All icons from `lucide-react` (inherited from Phase 1, no new icon library).

---

## Scroll Behavior

| Panel | Section | Scroll |
|-------|---------|--------|
| Email | Email list | `ScrollArea` wraps the full list. `aria-label="Unread email list"`. Scrollbar: shadcn default (thin, muted, auto-hide). |
| Calendar | Timed event list | `ScrollArea` wraps only the timed events section. `aria-label="Today's calendar events"`. Same scrollbar treatment. All-day section is above the scroll area (not inside it). |

---

## Polling and Refresh (Visual Contracts Only)

| Behavior | Spec |
|----------|------|
| Email auto-poll interval | 300 seconds / 5 min (TanStack Query `refetchInterval: 300_000`) |
| Calendar auto-poll interval | 600 seconds / 10 min (TanStack Query `refetchInterval: 600_000`) |
| Manual refresh | Clicking the header RefreshIcon triggers immediate refetch; icon enters spin state (inherited motion contract) |
| Caption timestamp | Updates every refetch completion; relative format |
| Panel independence | `useEmail` and `useCalendar` hooks are independent — one panel's error does not affect the other |
| Mutation refetch | After a successful archive, mark-read, or label action, `useEmail` invalidates its query to fetch fresh data silently in the background |

**Source:** CLAUDE.md § Per-panel poll cadence (email ~5 min, calendar ~10 min); 04-CONTEXT.md § Claude's Discretion

---

## Skeleton Shapes (Existing — No Modification Needed)

Both skeletons already exist in `PanelSkeletons.tsx` (scaffolded in Phase 1):

| Panel | Skeleton component | Shape |
|-------|--------------------|-------|
| Email | `EmailSkeleton` | 4 two-line rows: `[sender bar 45-60%] [subject bar 75-91%]` — 10px height lines, `--space-2` row gap |
| Calendar | `CalendarSkeleton` | 3 rows: `[44px time chip] [title bar 50-74%]` — 28px row height, `--space-2` gaps |

**Source:** `client/src/components/panels/PanelSkeletons.tsx` (confirmed — already implemented)

---

## Copywriting Contract (Phase 4 Panels)

Global copy (error state heading/body, caption format) is inherited from `01-UI-SPEC.md § Copywriting Contract` and must not be changed.

### Shared OAuth Copy

| Element | Copy |
|---------|------|
| Connect CTA | "Connect Google" |
| Reconnect CTA | "Reconnect Google" |
| Reconnect heading | "Google account disconnected" |
| Reconnect body | "Your session expired or access was revoked. Reconnect to continue." |

### Email Panel Copy

| Element | Copy |
|---------|------|
| Panel header name | `EMAIL` (ALL CAPS, inherited rule) |
| Refresh aria-label | `"Refresh EMAIL"` |
| Connect heading | "Connect Google to see your email" |
| Error heading | "Could not load EMAIL" |
| Error body | "Check the backend is running, then retry." (global, locked) |
| Error CTA | "Retry Connection" (global, locked) |
| Empty heading | "Inbox is clear" |
| Empty body | "No unread emails right now." |
| Overflow footer | "Showing 25 of {N} unread — open Gmail to see all" |
| Archive button label | "Archive" |
| Mark-read button label | "Mark read" |
| Label button label | "Label" |
| Label picker placeholder | "Search labels…" |
| Label picker empty | "No labels found." |
| Unread count badge aria | `"{N} unread emails"` |
| Email row aria-label | `"Email from {sender}: {subject}, {read/unread}"` |
| Archive button aria-label | `"Archive email from {sender}"` |
| Mark-read button aria-label | `"Mark email from {sender} as read"` |
| Label button aria-label | `"Apply label to email from {sender}"` |
| Email list aria-label | `"Unread email list"` |
| Caption | "~25 shown · {N} unread total" (when capped) / "Updated Nm ago" (when not capped) |

### Calendar Panel Copy

| Element | Copy |
|---------|------|
| Panel header name | `CALENDAR` (ALL CAPS, inherited rule) |
| Refresh aria-label | `"Refresh CALENDAR"` |
| Connect heading | "Connect Google to see your calendar" |
| Error heading | "Could not load CALENDAR" |
| Error body | "Check the backend is running, then retry." (global, locked) |
| Error CTA | "Retry Connection" (global, locked) |
| Empty heading | "No events today" |
| Empty body | "Your calendar is clear." |
| All-day section label | `ALL DAY` |
| In-progress badge | `IN PROGRESS` |
| Event row aria-label | `"{start-time}, {title}"` or `"{start-time}, {title}, in progress"` (timed events); `"{title}, all day"` (all-day events) |
| Event list aria-label | `"Today's calendar events"` |
| Caption | "Updated Nm ago" / "Updated just now" (global, locked) |

**Voice:** Terse and factual (inherited from Phase 1). No exclamation points. No "Oops". No anthropomorphic copy.

**Source:** 04-CONTEXT.md D-01, D-02, D-03, D-08, D-09; 01-UI-SPEC § Copywriting Contract

---

## New shadcn Components Required

`popover` and `command` are required for the label picker (D-05) and are NOT installed in Phase 1. The executor must install these before implementing the label picker:

```bash
npx shadcn@latest add popover command
```

No other new shadcn components are needed for Phase 4.

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official (`https://ui.shadcn.com`) | `badge`, `button`, `scroll-area`, `separator` (Phase 1), `popover`, `command` (new this phase) | Not required — official registry |

No third-party registries are used in Phase 4.

---

## Accessibility (Phase 4 Additions)

Inherits all rules from `01-UI-SPEC.md § Accessibility Baseline`. Additions specific to these panels:

### Email Panel

| Rule | Requirement |
|------|-------------|
| Email list | Render as `<ul role="list">` with each row as `<li>` |
| Email row | `aria-label="Email from {sender}: {subject}, {read/unread}"` on the `<li>` |
| Unread dot | `aria-hidden="true"` — the `<li>` aria-label communicates unread state |
| Action cluster | When hidden, action buttons must still be reachable via keyboard Tab (use `opacity: 0` not `display: none` on the cluster — the buttons remain in the tab order and the cluster reveals on `focus-within`) |
| Archive button | `aria-label="Archive email from {sender}"` |
| Mark-read button | `aria-label="Mark email from {sender} as read"` |
| Label button | `aria-label="Apply label to email from {sender}"` |
| Label picker popover | `role="combobox"` pattern via shadcn `Command`. `aria-label="Search and select Gmail label"` on `CommandInput`. |
| Unread count badge | `aria-label="{N} unread emails"` |
| ScrollArea | `aria-label="Unread email list"` |
| Connect button | `aria-label="Connect Google account"` |
| Reconnect button | `aria-label="Reconnect Google account"` |

### Calendar Panel

| Rule | Requirement |
|------|-------------|
| Event list (timed) | Render as `<ul role="list">` with each timed event as `<li>` |
| Event list (all-day) | Render as `<ul role="list">` with each all-day event as `<li>` |
| Timed event row | `aria-label="{start-time}, {title}"` or `aria-label="{start-time}, {title}, in progress"` |
| All-day event row | `aria-label="{title}, all day"` |
| In-progress badge | `aria-hidden="true"` — the `<li>` aria-label communicates "in progress" |
| All-day section label | `aria-hidden="false"` (descriptive, not decorative) |
| ScrollArea (timed) | `aria-label="Today's calendar events"` |

---

## Pre-population Audit

| Decision | Source | Status |
|----------|--------|--------|
| Connect Google CTA in Email/Calendar empty states (pre-auth) | 04-CONTEXT.md D-01 | Locked — used as connect state spec |
| Inline per-panel Reconnect error state on token failure | 04-CONTEXT.md D-02 | Locked — reconnect state spec |
| Hover-reveal triage icon buttons (archive/mark-read/label), visible on focus | 04-CONTEXT.md D-03 | Locked — action cluster behavior |
| Optimistic update + rollback on failure | 04-CONTEXT.md D-04 | Locked — optimistic behavior table |
| All Gmail labels searchable picker | 04-CONTEXT.md D-05 | Locked — Popover+Command pattern; flags popover/command as new installs |
| Immediate (no undo/confirm) | 04-CONTEXT.md D-06 | Locked — no confirm dialogs, no toasts |
| Claude email summarization deferred | 04-CONTEXT.md D-07 | Locked deferred — not designed |
| ~25 unread, newest first; true unread count in header | 04-CONTEXT.md D-08 | Locked — list cap and header badge spec |
| Calendar: hide declined, all-day pinned top, timed chronological | 04-CONTEXT.md D-09 | Locked — ordering and all-day section spec |
| 12-hour times (e.g. 9:30 AM) | 04-CONTEXT.md D-10 | Locked — time chip format |
| Email/Calendar panel slots already in panel-registry.ts (stagger index 1 and 5) | Codebase scan | Confirmed — Mail icon for email, Calendar icon for calendar |
| EmailSkeleton and CalendarSkeleton already in PanelSkeletons.tsx | Codebase scan | Confirmed — no modifications needed |
| PanelShell manages header; EmailPanel/CalendarPanel manage own PanelShell | Codebase scan of DashboardGrid.tsx pattern | Confirmed — follows Uptime/Agents/Notes pattern |
| Email poll cadence 5 min, Calendar 10 min | CLAUDE.md § Per-panel poll cadence | Locked — matches project guidance |
| Unread dot color: --primary (not --status-up) | Claude's discretion | Decided here — unread email is not a health signal; blue avoids conflation with uptime green |
| Email caption dot: --primary when unread > 0, --status-unknown when 0 | Claude's discretion | Decided here — same rationale as unread dot |
| Calendar caption dot: --primary when events exist, --status-unknown when none | Claude's discretion | Decided here — calendar data is not a health signal |
| In-progress event: left border-left 2px --primary + row bg tint + semibold title | Claude's discretion | Decided here — unmissable but not alarming; blue aligns with primary accent |
| Past event opacity: --muted-foreground text (no row opacity reduction) | Claude's discretion | Decided here — consistent with read-email pattern; keeps the row readable |
| Read email row: opacity 0.85 + muted text | Claude's discretion | Decided here — echoes terminal-job dimming (Phase 3) at a lighter touch |
| Overflow indicator text: "Showing 25 of {N} unread — open Gmail to see all" | Claude's discretion | Decided here — terse, factual, actionable (opens Gmail) |
| popover + command as new shadcn installs required | Codebase scan (ui/ dir) | Confirmed not present — flagged for executor |

No unresolved questions. All design contract decisions are pre-populated from locked upstream artifacts, codebase inspection, and discretion calls made above.

---

## Checker Sign-Off

- [x] Dimension 1 Copywriting: FLAG (non-blocking)
- [x] Dimension 2 Visuals: PASS
- [x] Dimension 3 Color: PASS
- [x] Dimension 4 Typography: PASS
- [x] Dimension 5 Spacing: PASS
- [x] Dimension 6 Registry Safety: PASS

**Approval:** approved 2026-06-17
