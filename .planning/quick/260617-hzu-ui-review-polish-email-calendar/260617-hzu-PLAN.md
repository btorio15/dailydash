---
type: quick
slug: ui-review-polish-email-calendar
created: 2026-06-17
autonomous: true
files_modified:
  - client/src/components/panels/PanelShell.tsx
  - client/src/components/panels/EmailPanel.tsx
  - client/src/components/panels/CalendarPanel.tsx
  - client/src/components/panels/LabelPicker.tsx
  - client/src/lib/api.ts
  - server/providers/email.ts
  - server/providers/email.test.ts
  - client/src/components/panels/EmailPanel.test.tsx
  - client/src/components/panels/CalendarPanel.test.tsx
must_haves:
  truths:
    - "Unread count badge appears in the EmailPanel PanelShell header, between the EMAIL name and the refresh icon"
    - "Both panels render the locked connect paragraph copy ('Connect Google to see your email' / '...calendar') with the CTA button reading 'Connect Google Account'"
    - "Hovering an all-day or timed calendar event row tints its background to --accent"
    - "When unread > 25 the email caption reads '~25 shown · {N} unread total'"
    - "A failed archive/mark-read flashes the row red for 1s with no toast"
    - "LabelPicker shows the Check at full opacity for labels already applied to the email"
    - "Subject indent and snippet gap use spacing tokens, not hardcoded 14px/4px"
    - "Full test suite stays green (baseline 228)"
  artifacts:
    - path: client/src/components/panels/PanelShell.tsx
      provides: "headerBadge + captionOverride optional slots"
    - path: server/providers/email.ts
      provides: "EmailMessage.labelIds populated from Gmail response"
  key_links:
    - from: EmailPanel.tsx
      to: PanelShell.tsx headerBadge slot
      via: "Badge passed as headerBadge prop"
    - from: EmailPanel.tsx EmailRow
      to: LabelPicker appliedLabelIds
      via: "email.labelIds threaded EmailPanel → EmailRow → LabelPicker"
---

<objective>
Raise the Phase 4 Email + Calendar panels from 18/24 to 24/24 against the locked
04-UI-SPEC design contract by closing the 8 UI-REVIEW findings.

Purpose: These panels are looked at every morning — the audited deviations (badge
in the wrong place, divergent connect copy, dead hover states, silent failure,
missing applied-label feedback, off-token spacing) erode the polish bar the project
holds itself to. Each fix maps to a specific locked spec value.

Output: Updated PanelShell, EmailPanel, CalendarPanel, LabelPicker, api.ts, and the
email provider — plus the tests that assert the old copy and the new labelIds field.
All copy and spec values are taken verbatim from 04-UI-SPEC.md.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
</execution_context>

<context>
@.planning/STATE.md
@CLAUDE.md
@.planning/phases/04-google-oauth-email-calendar/04-UI-REVIEW.md
@.planning/phases/04-google-oauth-email-calendar/04-UI-SPEC.md
@client/src/components/panels/PanelShell.tsx
@client/src/components/panels/EmailPanel.tsx
@client/src/components/panels/CalendarPanel.tsx
@client/src/components/panels/LabelPicker.tsx
@client/src/lib/api.ts
@server/providers/email.ts

<interfaces>
<!-- Contracts the executor needs. Already in the codebase — no exploration required. -->

PanelShell current props (client/src/components/panels/PanelShell.tsx):
  name, Icon, refreshLabel, children, isLoading, isFetching, onRefresh,
  lastFetchedAt, statusDot. Caption left text currently always renders
  `formatLastUpdated(lastFetchedAt ?? null)`. Header is a CardHeader flex-row:
  Icon → h2 (flex:1) → refresh <button>.

Client EmailMessage (client/src/lib/api.ts ~281):
  { id, from, subject, snippet, internalDate, isUnread }

Server EmailMessage (server/providers/email.ts ~26): same five+id fields.
Provider maps each message; res.data.labelIds is currently read ONLY to compute
isUnread (line ~113) and otherwise dropped.

LabelPicker props (client/src/components/panels/LabelPicker.tsx):
  { labels: Label[]; onSelect: (labelId) => void; senderName: string }.
  Check icon currently rendered with opacity:0 unconditionally (~line 115-121).

EmailRow props (EmailPanel.tsx ~300):
  { email, onArchive, onMarkRead, onApplyLabel, labels }. Hover pattern already
  present: useState isHovered/isFocused + onMouseEnter/onMouseLeave/onFocus/onBlur,
  backgroundColor var(--accent), transition 'background 120ms ease-out',
  borderRadius var(--radius-sm).

Archive/MarkRead mutations (client/src/lib/api.ts useArchiveEmail ~380,
  useMarkEmailRead ~425): both throw on non-ok and roll back cache in onError.
  onError currently only restores previous cache (no visual signal).
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: PanelShell headerBadge + captionOverride slots; move EmailPanel badge to header + add capped caption</name>
  <files>client/src/components/panels/PanelShell.tsx, client/src/components/panels/EmailPanel.tsx</files>
  <action>
Add two additive optional props to PanelShell — both must be safe no-ops when omitted so UptimePanel/AgentsPanel/ProjectNotesPanel/CalendarPanel are unaffected:
  - `headerBadge?: React.ReactNode` — rendered in the CardHeader between the `<h2>` name and the refresh `<button>`. Place it after the h2 and before the button JSX. Wrap in nothing extra; the badge node itself carries its own styling. Per 04-UI-SPEC D-08: "Position: Right of the h2 panel name, left of the refresh icon button". The h2 keeps flex:1 so the badge sits flush left of the refresh button.
  - `captionOverride?: string` — when set (non-undefined), the caption left `<span>` renders `captionOverride` instead of `formatLastUpdated(lastFetchedAt ?? null)`. Keep the relative-time forceTick interval as-is (it is harmless when overridden).

In EmailPanel.tsx, move the unread Badge out of CardContent into the header slot:
  - Delete the in-content badge block (currently EmailPanel.tsx ~587-613, the `{unreadCount > 0 && authenticated && (<div>...<Badge>...</Badge></div>)}`) and its wrapper div.
  - Build the same Badge as a local node (preserve EXACT existing styles: fontSize var(--text-label), fontWeight 400, padding 'var(--space-1) var(--space-2)', borderRadius var(--radius-sm), background 'color-mix(in oklch, var(--primary) 20%, transparent)', color var(--primary), border '1px solid color-mix(in oklch, var(--primary) 30%, transparent)', flexShrink 0, lineHeight 1) with aria-label={`${unreadCount} unread emails`} and text {unreadCount}.
  - Pass it to PanelShell as `headerBadge={unreadCount > 0 && authenticated ? <Badge .../> : undefined}` so visibility gating (D-08: shown only when count > 0 and authenticated; hidden in loading/connect/reconnect/error) is preserved by the conditional.
  - Add the capped caption: compute the override string only when capped. Per 04-UI-SPEC § Email Panel Caption Row + Copywriting Contract, left text = `~25 shown · ${unreadCount} unread total` when `unreadCount > CAP` (CAP=25, already defined as `showOverflow = unreadCount > CAP`), else fall through to the default. Pass `captionOverride={showOverflow ? \`~25 shown · ${unreadCount} unread total\` : undefined}`. Use the middle-dot " · " exactly as in the spec (U+00B7 with surrounding spaces).
Keep the Badge import in EmailPanel. Do not change CalendarPanel (it passes no badge/override — verifies the additive props are non-breaking).
  </action>
  <verify>
    <automated>cd client && npx tsc --noEmit && npm test -- --run src/components/panels/EmailPanel.test.tsx</automated>
  </verify>
  <done>PanelShell accepts headerBadge + captionOverride; EmailPanel renders the unread Badge in the PanelShell header (not CardContent) and emits "~25 shown · {N} unread total" when unreadCount > 25; tsc clean; EmailPanel tests pass.</done>
</task>

<task type="auto">
  <name>Task 2: Restore locked connect paragraph copy in both panels; rename CTA to "Connect Google Account"; update tests</name>
  <files>client/src/components/panels/EmailPanel.tsx, client/src/components/panels/CalendarPanel.tsx, client/src/components/panels/EmailPanel.test.tsx, client/src/components/panels/CalendarPanel.test.tsx</files>
  <action>
Restore the locked 04-UI-SPEC connect paragraph copy and disambiguate the button so the test selector no longer collides (the prior "Sign in with Google…" text was the test-compat workaround called out in UI-REVIEW finding 2).

EmailPanel.tsx ConnectBlock (~80): change the paragraph text from "Sign in with Google to see your email" to the locked string `Connect Google to see your email` (04-UI-SPEC Email Copy: Connect heading). Change the Button label from "Connect Google" to `Connect Google Account`. Keep `aria-label="Connect Google account"` exactly as-is (already consistent).

CalendarPanel.tsx ConnectBlock (~75): change "Sign in with Google to see your calendar" to `Connect Google to see your calendar` (04-UI-SPEC Calendar Copy: Connect heading). Change Button label "Connect Google" to `Connect Google Account`. Keep aria-label="Connect Google account".

Do NOT touch the Reconnect CTA copy ("Reconnect Google") in either panel — that is correct per spec.

Update tests so the connect-state assertion matches the new disambiguated button and does not falsely match the paragraph:
  - EmailPanel.test.tsx line 60: the populated/connect assertion `screen.getByText(/connect google/i)` now matches BOTH the paragraph ("Connect Google to see your email") and the button ("Connect Google Account"), which throws on getByText. Change it to assert the button specifically: `screen.getByRole('button', { name: /connect google account/i })`. Line 42 negative assertion `queryByText(/connect google/i)` in the loading test still holds (loading shows skeleton, no connect text) — leave it.
  - CalendarPanel.test.tsx line 54: same change — replace `screen.getByText(/connect google/i)` with `screen.getByRole('button', { name: /connect google account/i })`. Leave the line-36 loading negative assertion.
  - Leave reconnect assertions (lines 77 / 71) untouched.
  </action>
  <verify>
    <automated>cd client && npm test -- --run src/components/panels/EmailPanel.test.tsx src/components/panels/CalendarPanel.test.tsx</automated>
  </verify>
  <done>Both panels render the locked connect paragraph copy and a "Connect Google Account" button; the two affected tests select the button by role and pass.</done>
</task>

<task type="auto">
  <name>Task 3: Add hover state to AllDayEventRow and TimedEventRow</name>
  <files>client/src/components/panels/CalendarPanel.tsx</files>
  <action>
Mirror the EmailRow hover pattern (04-UI-SPEC All-Day Event Row + Timed Event Row: "Hover state: background → --accent, transition 120ms ease-out, border-radius: var(--radius-sm)").

AllDayEventRow (~277): add `const [isHovered, setIsHovered] = useState(false)`, add `onMouseEnter={() => setIsHovered(true)}` and `onMouseLeave={() => setIsHovered(false)}` to the `<li>`, and add `backgroundColor: isHovered ? 'var(--accent)' : 'transparent'` and `transition: 'background 120ms ease-out'` to its style (borderRadius var(--radius-sm) is already present).

TimedEventRow (~324): add the same useState + handlers. The row already has an always-on in-progress tint (`background: color-mix(in oklch, var(--primary) 10%, transparent)`); do NOT clobber it. Apply hover only to non-in-progress rows: set `backgroundColor: inProgress ? undefined : (isHovered ? 'var(--accent)' : 'transparent')` so the in-progress `background` from the spread object wins, and add `transition: 'background 120ms ease-out'`. Ensure the in-progress `background` (set via the `...(inProgress ? {...} : {})` spread) is not overridden — order the base style keys before the spread, or guard the hover key as above. borderRadius var(--radius-sm) is already present.

Add `useState` to the existing `react` import at the top of the file (currently CalendarPanel imports only from lucide-react / api / components — add `import { useState } from 'react'`).
  </action>
  <verify>
    <automated>cd client && npx tsc --noEmit && npm test -- --run src/components/panels/CalendarPanel.test.tsx</automated>
  </verify>
  <done>Both calendar row components track hover and tint to --accent (120ms ease-out) on mouseenter; in-progress rows keep their always-on tint; tsc clean; CalendarPanel tests pass.</done>
</task>

<task type="auto">
  <name>Task 4: Surface Gmail labelIds end-to-end; show applied-label check in LabelPicker</name>
  <files>server/providers/email.ts, server/providers/email.test.ts, client/src/lib/api.ts, client/src/components/panels/EmailPanel.tsx, client/src/components/panels/LabelPicker.tsx</files>
  <action>
UI-REVIEW finding 6 + 04-UI-SPEC Label Picker: "label already applied shows the check." Thread the message's labelIds from the provider to the picker.

server/providers/email.ts: add `labelIds: string[]` to the `EmailMessage` interface (~26). In the `.map((res) => {...})` (~107), add `labelIds: res.data.labelIds ?? []` to the returned object. Note: `res.data.labelIds` is already read inline for `isUnread` — reuse the same source; populate the new field from `res.data.labelIds ?? []`.

server/providers/email.test.ts: the mock message fixture already sets `labelIds: ['UNREAD', 'INBOX']` (~line 26). Add an assertion in the EM-01 describe block that the returned email exposes the labelIds array, e.g. after the existing `toHaveProperty` checks: `expect(data.emails[0]).toHaveProperty('labelIds')` and `expect(data.emails[0].labelIds).toContain('INBOX')`.

client/src/lib/api.ts: add `labelIds: string[]` to the client `EmailMessage` interface (~281) to mirror the server.

client/src/components/panels/EmailPanel.tsx: add `appliedLabelIds?: string[]` to EmailRowProps, pass `appliedLabelIds={email.labelIds}` from EmailRow to `<LabelPicker .../>`, and pass `appliedLabelIds` through from the `<EmailRow>` call site (email is already available — read `email.labelIds`). Simplest path: in the EmailRow render of LabelPicker, pass `appliedLabelIds={email.labelIds}` directly (email is in scope inside EmailRow), so no new EmailRow prop is strictly required — choose whichever keeps the prop surface minimal, but the LabelPicker MUST receive the current email's labelIds.

client/src/components/panels/LabelPicker.tsx: add `appliedLabelIds?: string[]` to LabelPickerProps. In the CommandItem map, compute `const applied = (appliedLabelIds ?? []).includes(label.id)` and set the Check icon `opacity: applied ? 1 : 0` (replacing the hardcoded `opacity: 0`). Keep the Check 12px / color var(--primary) / aria-hidden styling otherwise unchanged (04-UI-SPEC: Check from Lucide, 12px, var(--primary)).
  </action>
  <verify>
    <automated>cd server && npx tsc --noEmit && npm test -- --run providers/email.test.ts && cd ../client && npx tsc --noEmit && npm test -- --run src/components/panels/EmailPanel.test.tsx</automated>
  </verify>
  <done>Provider returns labelIds per message and a test asserts it; client EmailMessage mirrors the field; LabelPicker shows the Check at full opacity for labels already on the email; tsc clean both packages; tests pass.</done>
</task>

<task type="auto">
  <name>Task 5: Rollback error flash on archive/mark-read failure; tokenize subject indent + snippet gap</name>
  <files>client/src/lib/api.ts, client/src/components/panels/EmailPanel.tsx</files>
  <action>
Two changes in one task (both touch EmailPanel; the flash also touches api.ts).

(A) Rollback error flash (04-UI-SPEC § Optimistic Update and Rollback D-04/D-06): "row background flashes color-mix(in oklch, var(--status-down) 15%, transparent) for 1s — @keyframes, border-radius: var(--radius-sm)". No toast (D-06).
Approach — track a transient failed-id set in the EmailPanel and trigger it from the mutation onError:
  - In EmailPanel, add `const [flashIds, setFlashIds] = useState<Set<string>>(new Set())` and a helper `flashRow(id)` that adds id to the set, then after 1000ms removes it (setTimeout + cleanup-safe set update). Pass a per-id error callback into the mutations: call `archiveEmail(email.id, { onError: () => flashRow(email.id) })` and `markEmailRead(email.id, { onError: () => flashRow(email.id) })`. TanStack Query's `mutate(vars, { onError })` per-call callback fires alongside the hook-level onError (which still does the cache rollback in api.ts — leave that intact). This keeps api.ts rollback unchanged and localizes the flash to the panel.
  - Thread `isFlashing={flashIds.has(email.id)}` into EmailRow (add to EmailRowProps). On the row `<li>`, when isFlashing, apply the flash animation: add an animation that runs the keyframes for 1s. Define the keyframes once — add a `@keyframes emailRowErrorFlash` (or reuse an existing global keyframes file if one exists; the project uses a `spin` keyframes referenced in PanelShell, so a global stylesheet exists) that animates `background-color` from `color-mix(in oklch, var(--status-down) 15%, transparent)` back to transparent over 1s. Apply via inline style `animation: isFlashing ? 'emailRowErrorFlash 1s ease-out' : undefined` on the row, with borderRadius var(--radius-sm) (already present). Add the @keyframes to the same global CSS file that defines `spin` (locate it: grep for `@keyframes spin` under client/src). Keep it CSS-token-only (var(--status-down), var(--radius-sm)).
  - The flash must not fight the hover backgroundColor: when isFlashing, the animation drives background-color; let the animation take precedence (animation overrides the static backgroundColor during its run). Verify visually is out of scope here; ensure tsc + tests pass.

(B) Tokenize spacing (04-UI-REVIEW findings 7 + 8):
  - EmailPanel.tsx line ~398: replace `paddingLeft: '14px'` on the subject/snippet row with `paddingLeft: 'calc(6px + var(--space-2))'` (6px dot + var(--space-2) gap, per UI-REVIEW prescription). Keep the explanatory comment but update it to reflect the calc.
  - EmailPanel.tsx ~456: the action-cluster `paddingLeft: '14px'` (the "align with sender name" one) — also replace with `calc(6px + var(--space-2))` to keep both indents tracking the token.
  - EmailPanel.tsx line ~403: replace `gap: '4px'` on the subject/snippet line with `gap: 'var(--space-1)'` (var(--space-1) === 4px).
  </action>
  <verify>
    <automated>cd client && npx tsc --noEmit && npm test -- --run src/components/panels/EmailPanel.test.tsx</automated>
  </verify>
  <done>Archive/mark-read failures flash the row red for 1s via @keyframes (no toast); cache rollback in api.ts still fires; subject indent uses calc(6px + var(--space-2)) and snippet gap uses var(--space-1); tsc clean; EmailPanel tests pass.</done>
</task>

</tasks>

<verification>
- Full suite green: `cd client && npm test -- --run` and `cd server && npm test -- --run` (baseline 228 tests; no regressions).
- Typecheck: `cd client && npx tsc --noEmit` and `cd server && npx tsc --noEmit` both clean.
- No new hardcoded hex / Tailwind color utilities introduced (audit Pillar 3 must stay 4/4): `grep -rn "#[0-9a-fA-F]\{3,6\}\|text-\(blue\|red\|primary\)" client/src/components/panels/EmailPanel.tsx client/src/components/panels/CalendarPanel.tsx client/src/components/panels/PanelShell.tsx client/src/components/panels/LabelPicker.tsx` returns nothing relevant.
- All locked copy strings match 04-UI-SPEC verbatim (connect headings, "Connect Google Account" CTA, "~25 shown · {N} unread total" caption).
</verification>

<success_criteria>
- All 8 UI-REVIEW findings closed against their exact 04-UI-SPEC values.
- Unread badge in PanelShell header; connect copy restored in both panels with disambiguated CTA; calendar rows hover; capped email caption present; rollback flash works; LabelPicker applied-check shown; subject indent + snippet gap tokenized.
- Full test suite green (228 baseline, no regressions); both tsc packages clean.
- Additive PanelShell props do not affect Uptime/Agents/Notes/Calendar panels.
</success_criteria>

<output>
Each task is independently committable. Suggested commit messages:
- Task 1: `feat(04): move unread badge to PanelShell header + capped email caption (UI-REVIEW 1,4)`
- Task 2: `fix(04): restore locked connect copy + disambiguate CTA in both panels (UI-REVIEW 2)`
- Task 3: `feat(04): hover state on calendar event rows (UI-REVIEW 3)`
- Task 4: `feat(04): surface Gmail labelIds; show applied-label check (UI-REVIEW 6)`
- Task 5: `feat(04): rollback error flash + tokenize email spacing (UI-REVIEW 5,7,8)`
</output>
