---
phase: 04-google-oauth-email-calendar
audited: 2026-06-17
baseline: 04-UI-SPEC.md (approved 2026-06-17)
screenshots: not captured (dev server on port 5173 — Playwright CLI not available in audit env; code-only audit)
auditor: claude-sonnet-4-6
---

# Phase 04 — UI Review: Google OAuth + Email + Calendar

**Audited:** 2026-06-17
**Baseline:** 04-UI-SPEC.md (approved 2026-06-17, inherits 01-UI-SPEC.md)
**Screenshots:** Not captured (code-only audit — dev server detected on port 5173 but Playwright CLI unavailable)

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 2/4 | Connect heading copy deviates from spec in both panels; caption "~25 shown · {N} unread total" not implemented |
| 2. Visuals | 2/4 | Badge rendered in CardContent not PanelShell header; hover state missing on all-day + timed calendar rows; rollback error flash absent |
| 3. Color | 4/4 | Zero hex; zero Tailwind color utilities; 100% CSS-variable tokens throughout |
| 4. Typography | 4/4 | Only --text-body / --text-label; only fontWeight 400 / 600; no rogue Tailwind classes |
| 5. Spacing | 3/4 | Hardcoded 14px subject-indent and 4px snippet gap are off-spec; icon/component px values are intentional from spec |
| 6. Experience Design | 3/4 | All 7 states implemented; LabelPicker check icon always hidden (never reflects applied state); no rollback flash |

**Overall: 18/24**

---

## Top 3 Priority Fixes

1. **Badge position: rendered inside CardContent, spec requires it in PanelShell header** — Users scanning the panel header for unread count find an empty header and must look inside the content area. Add a `headerBadge` slot to `PanelShell` (or pass a `badge` render prop) and move the `<Badge>` there. This is the most visually prominent deviation from the spec wire.

2. **Connect heading copy diverges from spec in both panels** — UI-SPEC.md (lines 97, 174) mandates "Connect Google to see your email" / "Connect Google to see your calendar" as the paragraph text. Both panels render "Sign in with Google to see your email/calendar" (a test-compat workaround). Fix by renaming the button to "Connect Google Account" (disambiguates from the paragraph for test selectors) and restoring the spec paragraph text. The user-visible paragraph is part of the locked copywriting contract.

3. **Hover state missing on all-day and timed calendar event rows** — UI-SPEC.md specifies `background → --accent, transition 120ms ease-out` on hover for both row types. Neither `AllDayEventRow` nor `TimedEventRow` has `onMouseEnter` / `onMouseLeave` handlers or a hover background. Rows feel static and unresponsive to cursor. Add the same hover state pattern used in `EmailRow`.

---

## Detailed Findings

### Pillar 1: Copywriting (2/4)

**WARNING — 3 specific deviations; 1 BLOCKER-level UX omission**

#### BLOCKER: Connect heading copy — both panels

UI-SPEC.md § Connect State table, "Heading copy (Email)": `"Connect Google to see your email"`
UI-SPEC.md § Connect State table, "Heading copy (Calendar)": `"Connect Google to see your calendar"`

Actual (EmailPanel.tsx:80): `Sign in with Google to see your email`
Actual (CalendarPanel.tsx:75): `Sign in with Google to see your calendar`

The change was a test-compat workaround (04-05-SUMMARY.md § Decisions Made) because the test's `getByText(/connect google/i)` matched both the paragraph and the button. The copywriting contract is locked (04-UI-SPEC.md § Copywriting Contract). The fix is to change the button text to "Connect Google Account" or use a `data-testid` selector, not to modify the paragraph.

#### WARNING: Email caption text "~25 shown · {N} unread total" not implemented

UI-SPEC.md § Email Panel Caption Row: Left text = `"~25 shown · {N} unread total"` (when rendered count is capped) / `"Updated Nm ago"` (when count ≤ 25).

Actual: `PanelShell` has no `captionText` prop and always renders `formatLastUpdated(lastFetchedAt)`. EmailPanel.tsx passes no custom caption. When unreadCount > 25, the caption reads "Updated Nm ago" instead of "~25 shown · {N} unread total".

`PanelShell` would need a `captionOverride?: string` prop to support this. No such prop exists. The UI-SPEC caption contract is unimplemented for the capped state.

#### PASS: All CTA labels correct

"Connect Google" (button), "Reconnect Google" (button), "Archive", "Mark read", "Label", "Retry Connection" — all match spec verbatim.

#### PASS: All error/empty/reconnect body copy correct

"Google account disconnected", "Your session expired or access was revoked. Reconnect to continue.", "Inbox is clear", "No unread emails right now.", "No events today", "Your calendar is clear.", "Could not load EMAIL/CALENDAR", "Check the backend is running, then retry." — all match spec.

#### PASS: Overflow footer correct

Line 667: `Showing {CAP} of {unreadCount} unread — open Gmail to see all` — matches spec.

#### PASS: ARIA labels

All specified ARIA labels present: `aria-label="Unread email list"`, `"Today's calendar events"`, per-row `"Email from {sender}: {subject}, {read/unread}"`, per-row `"{time}, {title}"` / `"{time}, {title}, in progress"`, `"Archive email from {sender}"`, `"Mark email from {sender} as read"`, `"Apply label to email from {sender}"`, `"{N} unread emails"`. ConnectBlock and ReconnectBlock buttons carry `"Connect Google account"` / `"Reconnect Google account"`. All-day events use `"{title}, all day"`.

#### MINOR: LabelPicker placeholder uses ellipsis character, matches spec

`placeholder="Search labels…"` (line 86) — Unicode ellipsis `…` matches spec's "Search labels…". Correct.

---

### Pillar 2: Visuals (2/4)

**WARNING + two BLOCKER-level visual gaps**

#### BLOCKER: Unread count badge not in PanelShell header

UI-SPEC.md § Unread Count in Header (D-08): "displayed in the `PanelShell` header, between the panel name and the refresh icon."

Actual: The `<Badge>` is rendered inside `CardContent` (EmailPanel.tsx:586-611), in the panel body above the state machine, not in the card header alongside the panel name and refresh icon. `PanelShell` has no header badge slot.

Visual impact: The header remains sparse (panel name + refresh button only) while the badge appears as an in-body element. This breaks the expected visual hierarchy where the count is a header decoration. Users will look to the header for the count and find nothing.

#### BLOCKER: Hover state absent on all-day and timed calendar event rows

UI-SPEC.md § All-Day Event Row: `"Hover state: background → --accent, transition 120ms ease-out, border-radius: var(--radius-sm)"`
UI-SPEC.md § Timed Event Row: `"Hover state: background → --accent, transition 120ms ease-out, border-radius: var(--radius-sm)"`

`AllDayEventRow` (CalendarPanel.tsx:277-319): no `onMouseEnter`, no `onMouseLeave`, no `backgroundColor` style, no `useState` for hover. Row is completely static on cursor hover.

`TimedEventRow` (CalendarPanel.tsx:324-418): same absence. The in-progress row has `background: color-mix(...)` (always-on tint), but non-progress rows have no hover feedback at all.

In contrast, `EmailRow` in EmailPanel.tsx correctly implements hover (lines 309, 334-335). The calendar rows were not given the same treatment.

#### WARNING: Rollback error flash not implemented

UI-SPEC.md § Optimistic Update and Rollback (D-04): "Archive/Mark read rollback: row background flashes `color-mix(in oklch, var(--status-down) 15%, transparent)` for 1s — `@keyframes`, `border-radius: var(--radius-sm)`."

No `@keyframes` or CSS animation exists anywhere in EmailPanel.tsx or the project's component CSS for this flash. The `onError` callbacks in api.ts only call `queryClient.setQueryData` to restore the previous data — no visual flash signal. On mutation failure, the row silently reappears with no error indication. This is the only error feedback mechanism for triage actions (D-06 locked out toasts), so its absence means users get zero feedback when archive/mark-read fails.

#### PASS: Visual hierarchy correct

Icons all at 16px for states (connect, error, empty); 12px for action buttons; 10px for ChevronDown in LabelPicker. Sender name 600/muted distinction is implemented. Time chip right-aligned. Subject+snippet single line with em-dash separator. All-day dots present.

#### PASS: LabelPicker visual structure

Popover+Command pattern matches spec. 200px width, bottom/start positioning, 28px item height, Check icon present (though always-hidden — see Pillar 6).

#### PASS: IN PROGRESS highlight

Left 2px border-left primary, row background tint via color-mix(oklch, primary 10%), semibold title, IN PROGRESS badge with correct styling — all per spec.

---

### Pillar 3: Color (4/4)

**PASS — clean CSS-variable-only implementation**

Zero hardcoded hex values across EmailPanel.tsx, CalendarPanel.tsx, and LabelPicker.tsx. Zero Tailwind color utility classes (no `text-primary`, `bg-primary`, `text-blue-*`, etc.). Every color reference uses CSS custom property syntax (`var(--primary)`, `var(--muted-foreground)`, `var(--status-down)`, `var(--accent)`, `var(--foreground)`, `var(--border)`, `var(--popover)`, `var(--background)`).

`color-mix(in oklch, ...)` is used correctly for the unread badge background/border and IN PROGRESS badge, matching the exact spec formulas.

The reconnect `maxWidth: '220px'` on the body paragraph is a layout constraint, not a color value. No concerns.

**Score rationale:** This is a 4/4 pass. Theming is fully portable — both light and dark mode will work correctly from inherited CSS variables.

---

### Pillar 4: Typography (4/4)

**PASS — strictly two font sizes, two weights**

Font sizes: only `var(--text-body)` (13px) and `var(--text-label)` (11px). Zero Tailwind text-* classes. Zero hardcoded `font-size` px values.

Font weights: only `400` (regular) and `600` (semibold), the latter used contextually for unread senders and in-progress event titles. No other weights introduced.

ALL CAPS panel headers: "EMAIL" and "CALENDAR" passed to PanelShell.name prop (lines 561, 448). "ALL DAY" section label uses `textTransform: 'uppercase'` and `letterSpacing: '0.06em'` (CalendarPanel.tsx:496-497) — matches spec's `0.06em` exactly.

"IN PROGRESS" badge: all-caps string literal with `--text-label` size and weight 400 — correct per spec.

Line heights use `lineHeight: 1.3` throughout — consistent.

**Score rationale:** Typography is precisely controlled. 4/4.

---

### Pillar 5: Spacing (3/4)

**WARNING — two hardcoded spacing values not from the CSS-var scale**

The project spacing scale (inherited from 01-UI-SPEC.md) is: `--space-1` (4px), `--space-2` (8px), `--space-3` (12px), `--space-4` (16px)... etc. (powers-of-2 Tailwind-derived scale).

#### WARNING: Hardcoded 14px subject-line indent (EmailPanel.tsx:397, 455)

```
paddingLeft: '14px', // offset past unread dot (6px) + gap (8px) = 14px
```

The comment explains the calculation (6px dot + 8px gap = 14px). However, 14px is not a value on the spacing scale. The correct approach is `calc(6px + var(--space-2))` or `calc(var(--space-1) + var(--space-1) + var(--space-2))`. As a hardcoded value it will break alignment if either the dot size or the gap is ever changed from a CSS var.

#### WARNING: Hardcoded gap 4px on subject+snippet line (EmailPanel.tsx:402)

```
gap: '4px',
```

`var(--space-1)` equals 4px — this is on-scale but not token-referenced. Should be `gap: 'var(--space-1)'` for maintainability.

#### ACCEPTED: Component-spec px values

Icon widths/heights (`16px`, `12px`, `10px`, `6px`), button heights (`24px`), event row heights (`28px`), time chip width (`52px`), popover width (`200px`) — these are all explicitly specified in the UI-SPEC as fixed pixel measurements (not spacing scale values). Treating them as violations would be incorrect; they are implementation of the spec's dimensional contract.

#### ACCEPTED: `maxWidth: '220px'` on reconnect body text

Not from the spacing scale, but a visual-clamping value for the reconnect copy. No spec value given; reasonable default.

#### PASS: All spacing-scale uses correct

`var(--space-1)` and `var(--space-2)` used consistently throughout for gaps, paddings, margins. The separator margin `var(--space-1) 0` in CalendarPanel matches the spec's "margin: var(--space-1) 0". Action cluster gap `var(--space-1)` matches spec.

**Score rationale:** Two deviations are real but minor — one functional (off-scale hardcoded indent) and one stylistic (4px not tokenized). Neither breaks layout. Score 3/4.

---

### Pillar 6: Experience Design (3/4)

**WARNING — two missing interaction behaviors; 7-state machine is solid**

#### PASS: Full 7-state panel machine

Both EmailPanel and CalendarPanel implement all 7 specified states:
1. Loading → skeleton (EmailSkeleton / CalendarSkeleton)
2. Background refresh → contentOpacity 0.6 during isFetching (lines 553, 444)
3. Connect → ConnectBlock (correct AUTH check: `authenticated === false`)
4. Reconnect → ReconnectBlock (correct AUTH_ERROR-only trigger, T-04-20/T-04-24)
5. Error → ErrorBlock with Retry Connection
6. Empty → EmptyBlock with contextual copy
7. Populated → full scroll list

State transitions are clean: PanelShell never unmounts between states.

#### PASS: Optimistic mutations with rollback

`useArchiveEmail` and `useMarkEmailRead` implement full onMutate/cancelQueries/setQueryData/onError/onSettled cycle (api.ts lines 389-482). Rollback restores previous query data on failure.

#### PASS: Keyboard accessibility for action cluster

`opacity: 0` (not `display: none`) on action cluster (EmailPanel.tsx:458). Focus tracking via `onFocus`/`onBlur` with `contains(e.relatedTarget)` check (lines 325-329). Actions remain tab-reachable when hidden, cluster reveals on focus-within — matches D-03.

#### WARNING: LabelPicker check icon always hidden — applied state never shown

UI-SPEC.md § Label Picker: "label already applied shows the check" — the `Check` icon should appear at full opacity when a label is currently applied to the email.

Actual (LabelPicker.tsx:115-121): `Check` icon is rendered with `opacity: 0` for every item, unconditionally. `LabelPicker` has no `appliedLabelIds` prop and no mechanism to show a check for labels already applied. The close-on-select behavior is correct, but users have no visual confirmation of current label state.

#### WARNING: Rollback error flash not implemented (also flagged in Pillar 2)

UI-SPEC.md § Optimistic Update and Rollback: "row background flashes `color-mix(in oklch, var(--status-down) 15%, transparent)` for 1s" as the only error signal for archive/mark-read failure (D-06 prohibits toasts). When the Gmail API fails and the mutation rolls back, the row silently reappears. No CSS animation, no `@keyframes`, no flash state exists anywhere in EmailPanel.tsx or api.ts.

Combined with no toast (D-06 lock), this means mutation failures are completely silent to the user — they may not realize the action failed.

#### PASS: Unread badge correctly gated

Badge shown only when `unreadCount > 0 && authenticated` (line 586). Hidden during loading, connect, reconnect, and error states. Correct per spec.

#### PASS: CalendarPanel all-day ordering and separation

`allDayEvents` / `timedEvents` partition, separator only when both sections exist (line 523), "ALL DAY" label omitted when no all-day events. All-day section `flexShrink: 0` (pinned), timed ScrollArea `flex: 1` (scrollable). Correct per D-09.

#### PASS: Past event emphasis and in-progress detection

`isEventPast()` and `isEventInProgress()` correctly compare `Date.now()` to event start/end times. Past events get `--muted-foreground`. In-progress gets tint + border-left + semibold + badge.

#### PASS: 12-hour time format (D-10)

Both `formatEmailTime` (12h today, dayname/date for older) and `formatEventTime` use `{ hour: 'numeric', minute: '2-digit', hour12: true }`. Fixed 52px time chip width aligns titles.

---

## Registry Safety

`client/components.json` detected (shadcn initialized). All components (`badge`, `button`, `scroll-area`, `separator`, `popover`, `command`) are from the official shadcn registry (`https://ui.shadcn.com`). No third-party registry blocks listed in 04-UI-SPEC.md. Registry audit: 0 third-party blocks, no flags.

---

## Files Audited

| File | Lines | Role |
|------|-------|------|
| `client/src/components/panels/EmailPanel.tsx` | 676 | Email panel — 7 states, email rows, triage mutations |
| `client/src/components/panels/CalendarPanel.tsx` | 562 | Calendar panel — 7 states, all-day + timed sections |
| `client/src/components/panels/LabelPicker.tsx` | 133 | Gmail label combobox (Popover+Command) |
| `client/src/components/layout/DashboardGrid.tsx` | 132 | Grid wiring, panel branch dispatch |
| `client/src/components/panels/panel-registry.ts` | 74 | Panel registry — stagger indices, grid slots |
| `client/src/components/panels/PanelShell.tsx` | ~200 | Caption row and badge slot inspection |
| `client/src/lib/api.ts` | — | Optimistic mutation hooks inspection |
| `.planning/phases/04-google-oauth-email-calendar/04-UI-SPEC.md` | 922 | Design contract (audit baseline) |
| `.planning/phases/04-google-oauth-email-calendar/04-05-SUMMARY.md` | 169 | Email slice execution log |
| `.planning/phases/04-google-oauth-email-calendar/04-06-SUMMARY.md` | 189 | Calendar slice execution log |
| `.planning/phases/04-google-oauth-email-calendar/04-CONTEXT.md` | 114 | Locked decisions D-01 through D-10 |
