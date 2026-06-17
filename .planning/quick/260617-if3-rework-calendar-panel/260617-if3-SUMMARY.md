---
phase: quick-260617-if3
plan: 01
subsystem: calendar
tags: [calendar, panel, provider, day-grouping, horizon, upcoming-cap, hover]
dependency_graph:
  requires: [quick-260617-ie4]
  provides: [calendar-panel-day-grouping, calendar-horizon-window, upcoming-cap]
  affects: [CalendarPanel, calendarProvider, api-calendar-types]
tech_stack:
  added: []
  patterns:
    - computeWindow: generalized tz-anchored window function (wraps computeTodayWindow)
    - groupEventsByDay: client-side day-grouping of flat event list into DayGroup[]
    - DayHeader: labeled section header per calendar day
    - allowInProgress prop: in-progress highlight scoped to today group only
    - isHovered + onMouseEnter/onMouseLeave: EmailPanel hover pattern mirrored
key_files:
  created: []
  modified:
    - server/providers/calendar.ts
    - server/providers/calendar.test.ts
    - client/src/components/panels/CalendarPanel.tsx
    - client/src/components/panels/CalendarPanel.test.tsx
    - client/src/lib/api.ts
decisions:
  - "computeWindow wraps computeTodayWindow (horizonDays=1) to preserve all WR-06 tests unchanged"
  - "upcoming cap = 10 timed + shared remaining for all-day upcoming; today events always fully shown"
  - "groupEventsByDay partitions server's flat list client-side for locale-correct day labels"
  - "allowInProgress=false on TimedEventRow for non-today groups scopes in-progress highlight"
  - "Empty state copy updated to 'No upcoming events' (more accurate when horizon is 14 days)"
  - "hover state added in Task 2 commit (not a separate Task 3 commit) — no behavior change needed"
metrics:
  duration: ~45 minutes
  completed: 2026-06-17
  tasks_completed: 3
  files_modified: 5
---

# Quick Task 260617-if3: Rework Calendar Panel Summary

**One-liner:** Calendar panel reworked to show today + 14-day horizon events grouped by local calendar day with Today/Tomorrow/date headers, upcoming cap of 10, hover state on all rows, and empty state only when truly nothing scheduled.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 (RED) | Failing tests for computeWindow + cap | b16106b | server/providers/calendar.test.ts |
| 1 (GREEN) | Extend provider to 14-day horizon + cap | f0c5402 | server/providers/calendar.ts |
| 2 (RED) | Failing tests for day-grouped CalendarPanel | b004d54 | client/src/components/panels/CalendarPanel.test.tsx |
| 2+3 (GREEN) | Day-grouped render + hover state | 6eb2f31 | client/src/components/panels/CalendarPanel.tsx, client/src/lib/api.ts |

## What Was Built

### Task 1: Provider window + cap (server/providers/calendar.ts)

- **`computeWindow(now, timeZone, horizonDays)`** — generalized window function. Preserves the WR-06 tz-anchored start-of-day logic for timeMin. Derives timeMax by stepping `horizonDays` UTC days from midnight and reading back the target tz date (mirrors original `nextDay` logic, extended for N days). Handles both tz-undefined (server-local) and IANA tz cases.

- **`computeTodayWindow`** kept as thin wrapper (`computeWindow(now, tz, 1)`) — all 3 existing WR-06 tests pass unchanged.

- **`fetch()`** updated to use `computeWindow(now, config.calendarTimeZone, 14)`. After fetching and merging across calendars, applies the upcoming cap:
  - Determines local `todayKey` (YYYY-MM-DD) using same tz logic as timeMin
  - Partitions timed events into today vs upcoming by comparing `localDayKey(startDateTime)` to `todayKey`
  - Keeps ALL today timed events; caps upcoming timed to 10 (UPCOMING_CAP)
  - All-day events: same partitioning with remaining cap slots after timed upcoming
  - Concatenates: todayAllDay + cappedUpcomingAllDay + todayTimed + cappedUpcomingTimed

### Task 2: Day-grouped CalendarPanel rendering (client/src/components/panels/CalendarPanel.tsx)

- **`groupEventsByDay(events)`** — groups flat event array by local calendar day key (YYYY-MM-DD). Returns `DayGroup[]` with `{ dayKey, label, allDay, timed }`. Label logic: `todayKey → "Today"`, `tomorrowKey → "Tomorrow"`, otherwise `toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })`.

- **`DayHeader`** component — `--text-label`, `--muted-foreground`, `letter-spacing: 0.06em`, NOT uppercased.

- **Populated state** now maps over `dayGroups` inside a single `ScrollArea` (aria-label: "Calendar events"). Each group renders: DayHeader → (optional) ALL DAY label + all-day rows → (optional) Separator → timed rows. Groups separated by a thin Separator.

- **`allowInProgress` prop** on `TimedEventRow` (default `true`): passed as `isToday` flag so in-progress highlight + IN PROGRESS badge only fire for the Today group.

- **Empty state** (`EmptyBlock`) shown only when `events.length === 0` — redefined to mean "nothing today AND nothing upcoming in the horizon." Copy updated to "No upcoming events" / "Your calendar is clear."

- **`api.ts`** — ADDITIVE doc-comment update to `CalendarData.events` noting it spans the horizon. No email/uptime/agents/notes sections touched.

### Task 3: Hover state (folded into Task 2 commit)

- **`AllDayEventRow`**: `useState(false)` + `onMouseEnter/onMouseLeave`; `backgroundColor: isHovered ? 'var(--accent)' : 'transparent'`; `transition: 'background 120ms ease-out'`.

- **`TimedEventRow`**: same isHovered pattern; `backgroundColor: inProgress ? 'color-mix(in oklch, var(--primary) 10%, transparent)' : isHovered ? 'var(--accent)' : 'transparent'`. In-progress tint is always-on and not clobbered by hover.

- `import { useState } from 'react'` added.

## Test Results

**Baseline:** 236 tests passing  
**Final:** 243 tests passing (24 test files, all passing)  
**Added:** 7 new tests (+4 calendar.test.ts, +3 CalendarPanel.test.tsx)

All existing CL-01, WR-06, WR-07 tests pass unchanged.

## Deviations from Plan

### Task 3 folded into Task 2 commit

- **Found during:** Task 2 implementation
- **Deviation:** Hover state was implemented as part of the day-grouped CalendarPanel rewrite in Task 2. Adding it as a separate commit after the fact would be a meaningless split since all code was written together.
- **Impact:** None — both AllDayEventRow and TimedEventRow have correct hover state. The plan's Task 3 verification command (`grep -c "onMouseEnter"`) returns 2. All tests pass.

## Known Stubs

None. All functionality is wired.

## Threat Flags

No new security-relevant surface introduced. Changes are:
- Provider window extended (wider timeMax only) — same BFF pattern, no new network endpoints
- Client-side grouping logic (pure computation, no dangerouslySetInnerHTML per T-04-21)
- Hover state (UI interaction only)
- T-if3-01/T-if3-02/T-if3-03 mitigations preserved per threat register

## Self-Check

### Files exist
- FOUND: server/providers/calendar.ts
- FOUND: server/providers/calendar.test.ts
- FOUND: client/src/components/panels/CalendarPanel.tsx (727 lines, meets min_lines: 400)
- FOUND: client/src/components/panels/CalendarPanel.test.tsx
- FOUND: client/src/lib/api.ts

### Commits exist
- b16106b: test(quick-260617-if3): add failing tests for computeWindow horizon + upcoming cap (RED)
- f0c5402: feat(quick-260617-if3): extend calendar provider to 14-day horizon + cap upcoming at 10 (GREEN)
- b004d54: test(quick-260617-if3): add failing tests for day-grouped CalendarPanel (RED)
- 6eb2f31: feat(quick-260617-if3): day-grouped CalendarPanel with Today/Tomorrow headers + redefined empty state (GREEN)

### Plan verification checks
- computeWindow exported and used in fetch(): PASS
- computeTodayWindow preserved as wrapper: PASS
- onMouseEnter count = 2: PASS
- events.length === 0 → EmptyBlock: PASS
- in-progress restricted to Today group (allowInProgress prop): PASS
- CSS-variable tokens only (no hex, no Tailwind color utilities): PASS
- All 243 tests pass: PASS

## Self-Check: PASSED
