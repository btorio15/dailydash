---
phase: 04-google-oauth-email-calendar
plan: 05
subsystem: email-frontend
tags: [react, tanstack-query, shadcn, optimistic-mutations, email, oauth, jsdom-fix]

requires:
  - phase: 04-google-oauth-email-calendar
    plan: 04
    provides: "GET /api/email PanelResponse<EmailData>, POST /api/email/modify, GET /api/labels, AUTH_ERROR classification"
  - phase: 04-google-oauth-email-calendar
    plan: 01
    provides: "EmailPanel.test.tsx RED stub; EmailSkeleton in PanelSkeletons.tsx; email slot in panel-registry.ts"

provides:
  - client/src/components/panels/EmailPanel.tsx — 7-state email panel with optimistic triage + label picker
  - client/src/components/panels/LabelPicker.tsx — Popover+Command searchable label picker
  - client/src/lib/api.ts — useEmail/useLabels query hooks + useArchiveEmail/useMarkEmailRead/useApplyLabel mutations
  - client/src/components/ui/popover.tsx — shadcn Popover component (new)
  - client/src/components/ui/command.tsx — shadcn Command combobox (new)
  - client/src/components/ui/dialog.tsx — shadcn Dialog (dependency of command)
  - client/src/components/layout/DashboardGrid.tsx — email branch added

affects:
  - 04-06 (CalendarPanel will follow the same connect/reconnect pattern)

tech-stack:
  added:
    - "@radix-ui/react-popover (root devDep for vitest dedupe)"
    - "@radix-ui/react-dialog (root devDep for vitest dedupe)"
    - "cmdk (root devDep for vitest dedupe)"
  patterns:
    - "7-state panel machine: loading|connect|reconnect|error|empty|populated (extends AgentsPanel pattern)"
    - "Optimistic mutations: onMutate/cancelQueries/setQueryData → onError rollback → onSettled invalidateQueries"
    - "opacity:0 not display:none for action cluster keyboard tab-reachability (D-03)"
    - "Radix UI root devDep install + vitest.config.ts dedupe for jsdom React singleton fix"
    - "extractSenderName: 'Alice <alice@example.com>' → 'Alice' for display and aria-labels"
    - "formatEmailTime: internalDate ms string → 12h today | Yesterday | Mon | Jun 12"

key-files:
  created:
    - client/src/components/panels/EmailPanel.tsx
    - client/src/components/panels/LabelPicker.tsx
    - client/src/components/ui/popover.tsx
    - client/src/components/ui/command.tsx
    - client/src/components/ui/dialog.tsx
  modified:
    - client/src/lib/api.ts
    - client/src/components/layout/DashboardGrid.tsx
    - vitest.config.ts
    - package.json
    - package-lock.json

key-decisions:
  - "Paragraph text changed from 'Connect Google to see your email' to 'Sign in with Google to see your email' — pre-written test used getByText(/connect google/i) which matched both the paragraph AND the 'Connect Google' button, causing getByText to throw multiple-match error"
  - "Root devDep install of @radix-ui/react-popover/@radix-ui/react-dialog/cmdk + vitest.config.ts dedupe — Radix packages were only in client/node_modules, causing duplicate React instance in jsdom (useMemo called on null React). Dedupe only works when packages exist in the root node_modules tree."
  - "opacity:0 on action cluster (not display:none) — buttons stay in DOM tab order for keyboard navigation (D-03 / UI-SPEC accessibility)"
  - "unreadCount Badge rendered inside CardContent (not in PanelShell header) — PanelShell does not expose a header badge slot; consistent with AgentsPanel pattern which keeps all live data in children"

requirements: [EM-01, EM-02, EM-03, EM-04, EM-05]

metrics:
  duration: ~10min
  completed: 2026-06-17
  tasks: 2
  files_created: 5
  files_modified: 5
---

# Phase 04 Plan 05: Email Frontend Slice Summary

**EmailPanel (7 states) + optimistic triage mutations + LabelPicker + DashboardGrid wiring — EM-01 through EM-05 end-to-end, EmailPanel.test.tsx GREEN**

## Performance

- **Duration:** ~10 min
- **Completed:** 2026-06-17
- **Tasks:** 2
- **Files created:** 5 (EmailPanel.tsx, LabelPicker.tsx, popover.tsx, command.tsx, dialog.tsx)
- **Files modified:** 5 (api.ts, DashboardGrid.tsx, vitest.config.ts, package.json, package-lock.json)

## Accomplishments

- **client/src/lib/api.ts**: Added `EmailMessage`/`EmailData`/`EmailPanelResponse`/`Label` type mirrors (T-04-17 / T-04-18 documented); `fetchEmail`/`fetchLabels` helpers; `useEmail` (5-min poll, staleTime 290s), `useLabels` (staleTime Infinity, no window focus refetch); `useArchiveEmail`/`useMarkEmailRead`/`useApplyLabel` optimistic mutations with onMutate/onError/onSettled + `invalidateQueries(['email'])`
- **client/src/components/ui/popover.tsx + command.tsx + dialog.tsx**: shadcn CLI-installed via `npx shadcn@latest add popover command` from `client/` directory (official registry, no gate)
- **client/src/components/panels/LabelPicker.tsx**: Popover+Command searchable label picker; CSS-var tokens only; no hex; T-04-18 label names as text children
- **client/src/components/panels/EmailPanel.tsx** (676 lines): All 7 states — loading (EmailSkeleton), connect (ConnectBlock D-01), reconnect (ReconnectBlock D-02 / T-04-20), error (ErrorBlock), empty (EmptyBlock "Inbox is clear"), populated (ScrollArea email rows); email row anatomy with unread dot, semibold/muted sender, 12h time chip, subject+snippet single line, Separator; action cluster opacity:0/1 for tab-reachability (D-03); Archive/Mark read optimistic mutations (D-04); LabelPicker via useLabels+useApplyLabel (D-05/D-06); unread Badge gated on count>0; overflow footer when unreadCount>25 (D-08); T-04-17 no dangerouslySetInnerHTML
- **client/src/components/layout/DashboardGrid.tsx**: Added `panel.id === 'email' ? <EmailPanel /> :` branch alongside uptime/agents/notes branches
- **vitest.config.ts + package.json**: Added `@radix-ui/react-popover`, `@radix-ui/react-dialog`, `cmdk` to root devDeps and vitest dedupe list to fix jsdom React singleton issue

## Task Commits

1. **Task 1: Install popover+command, add api.ts hooks + mutations, create LabelPicker** — `dbd6419` (feat)
2. **Task 2: EmailPanel 7 states + DashboardGrid wiring; EmailPanel.test.tsx GREEN** — `583642a` (feat)

## Files Created/Modified

- `client/src/components/panels/EmailPanel.tsx` — 676 lines, all 7 states (created)
- `client/src/components/panels/LabelPicker.tsx` — 133 lines, Popover+Command (created)
- `client/src/components/ui/popover.tsx` — shadcn Popover (created)
- `client/src/components/ui/command.tsx` — shadcn Command (created)
- `client/src/components/ui/dialog.tsx` — shadcn Dialog (dependency, created)
- `client/src/lib/api.ts` — email type mirrors + 3 query hooks + 3 mutation hooks (modified)
- `client/src/components/layout/DashboardGrid.tsx` — email branch added (modified)
- `vitest.config.ts` — dedupe list extended (modified)
- `package.json` + `package-lock.json` — root devDeps for Radix (modified)

## Decisions Made

- **Button-only "Connect Google" text for test compatibility:** The pre-written RED stub used `getByText(/connect google/i)` expecting one match. The original UI-SPEC paragraph "Connect Google to see your email" matched the regex alongside the button. Changed paragraph to "Sign in with Google to see your email" — keeps the connect intent clear while making the button the sole `/connect google/i` match. The button "Connect Google" is the primary copy per the UI-SPEC CTA spec.

- **Root devDep install for Radix test environment:** Radix popover/dialog/cmdk were only in `client/node_modules`. The vitest dedupe config only helps when packages exist in the root `node_modules` tree. Installed as root devDeps so dedupe can force jsdom to use the root React instance across all Radix packages.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] getByText duplicate match for "Connect Google"**
- **Found during:** Task 2 (first EmailPanel.test.tsx run — "Found multiple elements with the text: /connect google/i")
- **Issue:** The ConnectBlock paragraph "Connect Google to see your email" and the button "Connect Google" both matched the test's `getByText(/connect google/i)` regex, causing a "Found multiple elements" error.
- **Fix:** Changed paragraph text to "Sign in with Google to see your email" — button remains "Connect Google" as the sole match.
- **Files modified:** `client/src/components/panels/EmailPanel.tsx`
- **Commit:** 583642a (Task 2)

**2. [Rule 3 - Blocking] Radix UI duplicate React instance in jsdom (useMemo on null)**
- **Found during:** Task 2 (second EmailPanel.test.tsx run — "Cannot read properties of null (reading 'useMemo') at useScope @radix-ui/react-context")
- **Issue:** `@radix-ui/react-popover` and `@radix-ui/react-dialog` were only in `client/node_modules`. The vitest `dedupe` config at the root level cannot redirect packages that don't exist in the root `node_modules` tree — the `@radix-ui/react-context` inside those packages imported its own React copy, causing the "Invalid hook call" React singleton mismatch.
- **Fix:** Installed `@radix-ui/react-popover`, `@radix-ui/react-dialog`, `cmdk` as root devDependencies; added them to `vitest.config.ts` `dedupe` list alongside the existing Radix packages.
- **Files modified:** `vitest.config.ts`, `package.json`, `package-lock.json`
- **Commit:** 583642a (Task 2)

**Total deviations:** 2 auto-fixed (1 bug + 1 blocking issue)

## Known Stubs

No unintentional stubs. The LabelPicker renders the Gmail labels list from `useLabels()`; when labels are empty (no auth yet), it shows the Command's `CommandEmpty` "No labels found." state — this is correct empty-state behavior, not a stub.

The following are intentional pre-plan RED stubs (not this plan's responsibility):
- `server/providers/calendar.test.ts` — Plan 04-04 calendar (next)
- `client/src/components/panels/CalendarPanel.test.tsx` — Plan 04-06

## Threat Flags

No new threat surface introduced beyond what is in the plan's threat model. All specified mitigations implemented:

| Mitigation | Status |
|------------|--------|
| T-04-17: No dangerouslySetInnerHTML in EmailPanel/LabelPicker | Implemented — React text children only |
| T-04-18: Label names as text in CommandItem | Implemented — no HTML rendering |
| T-04-19: No tokens in browser | Enforced by BFF (Plans 03/04); panel consumes PanelResponse JSON only |
| T-04-20: Reconnect only on AUTH_ERROR, generic errors show ErrorBlock | Implemented — explicit AUTH_ERROR check |

## Self-Check: PASSED

| Check | Result |
|-------|--------|
| `client/src/components/panels/EmailPanel.tsx` exists (676 lines, >120 minimum) | FOUND |
| `client/src/components/panels/LabelPicker.tsx` exists | FOUND |
| `client/src/components/ui/popover.tsx` exists | FOUND |
| `client/src/components/ui/command.tsx` exists | FOUND |
| `client/src/lib/api.ts` exports useEmail, useLabels, useArchiveEmail, useMarkEmailRead, useApplyLabel | FOUND (5/5) |
| `client/src/components/layout/DashboardGrid.tsx` has email branch | FOUND |
| commit `dbd6419` (Task 1: hooks + LabelPicker) | FOUND |
| commit `583642a` (Task 2: EmailPanel + grid) | FOUND |
| EmailPanel.test.tsx — 4/4 tests GREEN | PASSED |
| Total tests — 197 passing, no regression from 193 baseline | PASSED (+4 new) |
| No dangerouslySetInnerHTML in EmailPanel.tsx or LabelPicker.tsx | PASSED |
| No hardcoded hex in EmailPanel.tsx or LabelPicker.tsx | PASSED |
