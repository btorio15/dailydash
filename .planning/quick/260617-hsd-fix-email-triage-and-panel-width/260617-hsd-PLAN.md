---
phase: quick-260617-hsd
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - server/providers/email.ts
  - server/routes/email-modify.ts
  - server/providers/email.test.ts
  - client/src/components/layout/DashboardGrid.module.css
  - client/src/components/panels/EmailPanel.tsx
autonomous: true
requirements: [EM-03, EM-04, EM-05]

must_haves:
  truths:
    - "Archiving an email removes it from the panel and it does NOT reappear after refetch"
    - "Marking an email read removes the unread dot and it does NOT revert after refetch"
    - "The email panel stays within its grid column and does not overflow the viewport once emails load"
  artifacts:
    - path: "server/providers/email.ts"
      provides: "EmailProvider.invalidate() that clears cachedData and lastFetchedAt"
      contains: "invalidate"
    - path: "server/routes/email-modify.ts"
      provides: "emailProvider.invalidate() call after each successful gmail modify"
      contains: "emailProvider.invalidate()"
    - path: "client/src/components/layout/DashboardGrid.module.css"
      provides: "min-width: 0 on all panel grid-item classes"
      contains: "min-width: 0"
  key_links:
    - from: "server/routes/email-modify.ts"
      to: "emailProvider.invalidate"
      via: "import from ../providers/email.js + call after messages.modify"
      pattern: "emailProvider\\.invalidate\\(\\)"
    - from: "client/src/components/panels/EmailPanel.tsx"
      to: "sender-name span"
      via: "minWidth: 0 on the flex: '1 1 0' span"
      pattern: "minWidth: 0"
---

<objective>
Fix two user-reported Phase 4 email-panel bugs:

1. **Triage cache staleness** — archive / mark-read / apply-label visibly revert after the client refetches, because the server `EmailProvider` serves a stale 5-minute-TTL cache that still contains the modified email. The mutation succeeds on Gmail but never busts the *server* cache.
2. **Email panel overflow** — once real emails load, the panel grid-item grows ~2.5x and overflows the window. Classic CSS-grid blowout: grid items default to `min-width: auto` and refuse to shrink below the `white-space: nowrap` email rows' min-content width.

Purpose: Restore correct triage behavior (the core daily-use email workflow) and stop the layout breaking when emails are present.
Output: `EmailProvider.invalidate()` + wiring, panel grid-item `min-width: 0` fix, sender-span ellipsis safety, and a unit test for `invalidate()`.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@./CLAUDE.md

<interfaces>
<!-- Confirmed from codebase. Use directly — no exploration needed. -->

server/providers/email.ts — singleton `emailProvider`, class fields:
  lastFetchedAt: Date | null = null
  private cachedData: EmailData | null = null
  async fetch(): Promise<EmailData>          // populates cachedData + lastFetchedAt
  async getOrFetch(maxAgeMs): Promise<EmailData>  // serves cachedData within maxAgeMs

server/routes/email-modify.ts — currently imports:
  import { getOAuth2Client } from '../auth/oauth.js'
  import { isGoogleAuthError } from '../auth/error.js'
  Three actions each call `await gmail.users.messages.modify({...})`, then `return c.json({ ok: true })` at line 83.

DashboardGrid.module.css grid-item classes (only set min-height: 0, NOT min-width):
  .panelUptime  (line 26)
  .panelEmail   (line 31)
  .panelWeather, .panelAgents, .panelNotes, .panelCalendar, .panelQuicklinks  (lines 37-43)

EmailPanel.tsx sender-name span (lines 363-376): has `flex: '1 1 0'`, overflow hidden,
  whiteSpace nowrap, textOverflow ellipsis — but NO `minWidth: 0`. Subject/snippet spans already have minWidth:0.

email.test.ts harness: each test does `const { emailProvider } = await import('./email.js')`,
  googleapis is vi.mocked, `vi.resetModules()` runs in beforeEach so the singleton is fresh per test.
</interfaces>
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: Bust server email cache on triage</name>
  <files>server/providers/email.ts, server/routes/email-modify.ts, server/providers/email.test.ts</files>
  <behavior>
    - After `fetch()` populates the cache, calling `invalidate()` clears it so the next
      `getOrFetch(300_000)` re-fetches instead of returning the stale snapshot.
    - Existing EM-01/EM-02/CR-02 tests still pass.
  </behavior>
  <action>
    In server/providers/email.ts, add a public `invalidate()` method to the EmailProvider class
    that sets `this.cachedData = null` and `this.lastFetchedAt = null` (same fields the CR-02 auth-error
    path already nulls). Document it as "Drop the cached snapshot so the next getOrFetch re-fetches —
    called by the triage route after a successful gmail modify (EM-03/04/05)".

    In server/routes/email-modify.ts, add `import { emailProvider } from '../providers/email.js'` to the
    existing imports (alongside getOAuth2Client / isGoogleAuthError). After the if/else-if action block
    succeeds and BEFORE `return c.json({ ok: true })` (line 83), call `emailProvider.invalidate()`. Place
    the call once after the block so it covers all three actions (archive, mark-read, apply-label). Do NOT
    invalidate inside the catch — a failed modify must not bust the cache.

    In server/providers/email.test.ts, add a `describe` block for invalidate(): import the singleton via
    `await import('./email.js')`, call `await emailProvider.fetch()` to populate the cache, then call
    `emailProvider.invalidate()` and assert `emailProvider.lastFetchedAt === null`. Then make the googleapis
    list mock return a different payload (or use a fresh mock call) and assert that a subsequent
    `getOrFetch(300_000)` re-invokes the API (e.g. via spy call-count or changed result) rather than serving
    the pre-invalidate cache. Follow the existing CR-02 test's pattern for reaching into the gmail mock.
  </action>
  <verify>
    <automated>cd "/Users/bentorio/Desktop/Personal Projects/dailydash/.claude/worktrees/gsd-new-project" && npm test -- server/providers/email.test.ts</automated>
  </verify>
  <done>email.test.ts passes including the new invalidate() test; email-modify.ts imports and calls emailProvider.invalidate() after success only.</done>
</task>

<task type="auto">
  <name>Task 2: Fix email panel grid overflow</name>
  <files>client/src/components/layout/DashboardGrid.module.css, client/src/components/panels/EmailPanel.tsx</files>
  <action>
    In client/src/components/layout/DashboardGrid.module.css, add `min-width: 0;` alongside the existing
    `min-height: 0;` in three places: `.panelUptime`, `.panelEmail`, and the grouped
    `.panelWeather, .panelAgents, .panelNotes, .panelCalendar, .panelQuicklinks` rule. This overrides the
    grid item default `min-width: auto`, allowing the `1fr` track to shrink below the email rows' nowrap
    min-content width — fixing the ~2.5x blowout that only appears once real emails load.

    In client/src/components/panels/EmailPanel.tsx, add `minWidth: 0,` to the sender-name span's inline
    style object (the span with `flex: '1 1 0'` at lines 363-376). The subject/snippet spans already have
    minWidth:0; this gives the sender span the same ellipsis safety so a long sender name truncates instead
    of forcing the row wider.
  </action>
  <verify>
    <automated>cd "/Users/bentorio/Desktop/Personal Projects/dailydash/.claude/worktrees/gsd-new-project" && grep -c 'min-width: 0' client/src/components/layout/DashboardGrid.module.css | grep -qx 3 && grep -q 'minWidth: 0' client/src/components/panels/EmailPanel.tsx && npm test -- client/src/components/panels/EmailPanel.test.tsx</automated>
  </verify>
  <done>DashboardGrid.module.css has min-width:0 on all three panel grid-item rules; EmailPanel.tsx sender span has minWidth:0; EmailPanel.test.tsx still passes.</done>
</task>

</tasks>

<verification>
- Full suite stays green: `npm test` → 226+ tests pass (new invalidate test added).
- email-modify.ts busts the server cache on every successful triage action.
- Email panel grid-item carries min-width:0 so it cannot overflow once emails load.
</verification>

<success_criteria>
- `EmailProvider.invalidate()` exists and is called after successful archive/mark-read/apply-label.
- Archiving / marking-read an email no longer reverts after the client refetches.
- Email panel stays within its column; long sender/subject/snippet text truncates with ellipsis.
- Existing test suite remains green; new invalidate() unit test passes.
</success_criteria>

<output>
Create `.planning/quick/260617-hsd-fix-email-triage-and-panel-width/260617-hsd-SUMMARY.md` when done.
</output>
