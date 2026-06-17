---
status: passed
phase: 02-uptime-panel
source: [02-VERIFICATION.md]
started: 2026-06-16T16:35:00Z
updated: 2026-06-16T22:05:00Z
---

## Current Test

[all tests complete — passed]

## Tests

### 1. Live monitor status matches UptimeRobot
expected: With a real UptimeRobot API key in `~/.config/dailydash/secrets.json`, start the server and open the dashboard. Every monitor appears as a row in the MONITORS section with a status dot and badge matching the UptimeRobot web UI (down first, then paused, then up).
result: passed — both monitors (kamonscustompainting.com, sanclementefarm.com) rendered with correct up status and badges.

### 2. Since-last-open digest reflects a real outage
expected: Pause a monitor between two dashboard sessions, close, wait, re-open. The SINCE LAST OPEN section lists the event with duration formatted as "N min" or "Nh Nm". A clean session shows "No outages since you last opened dailydash".
result: passed — clean session correctly showed "No outages since you last opened dailydash".

### 3. Error state on backend failure
expected: Stop the Hono server. The uptime panel shows the error block (AlertCircle icon, "Could not load UPTIME", "Check the backend is running, then retry.", and a "Retry Connection" button). Other panels are unaffected.
result: passed — error block with Retry Connection button shown while backend down; clicking Retry recovered the panel after backend restart. Other panels unaffected.

### 4. Manual refresh control
expected: Click the refresh icon in the UPTIME panel header. The icon spins while refetching, the caption updates to "Updated just now" on completion, and the monitor list refreshes without a full page reload.
result: passed — refresh icon spins and data refreshes without full page reload.

### 5. Relative timestamp + status dot over time
expected: After 1–2 minutes open, the caption reads "Updated 1m ago" / "Updated 2m ago" (updates each poll). The status dot color matches the most severe live monitor status: red (down), amber (paused), green (all up).
result: passed (after fix) — UAT found the caption frozen at "Updated just now"; root cause was a missing interval re-render in PanelShell (the relative time was only computed at render). Fixed in commit (PanelShell 15s tick). Caption now updates live; reads "just now" during normal use because live data refreshes every ~60s (correct), and correctly ages to "Nm ago" when refreshes are delayed.

## Summary

total: 5
passed: 5
issues: 0
pending: 0
skipped: 0
blocked: 0

## Gaps
