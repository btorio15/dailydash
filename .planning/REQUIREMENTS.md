# Requirements: dailydash

**Milestone:** v1.1 — Travel Destination Panel
**Defined:** 2026-06-20
**Core Value:** You never miss a site going down — uptime must always work, as live status plus a "since you last opened it" digest.

> v1.0 MVP requirements (30, all shipped) are archived in `milestones/v1.0-REQUIREMENTS.md`.

## v1.1 Requirements

Requirements for the v1.1 milestone. Each maps to exactly one roadmap phase.

### Today's Destination (TRV)

- [x] **TRV-01**: User sees a "Today's Destination" panel showing the day's pick — city, country, and the one-line hook the upstream agent wrote.
- [x] **TRV-02**: The panel shows the destination's hero image; if the image is not present yet (the local photo job runs after the agent), it degrades gracefully to a text-only card.
- [x] **TRV-03**: The panel always reflects the current day's pick, resolved from the vault's run-status pointer, and refreshes on the dashboard's normal polling cycle.
- [x] **TRV-04**: When there is no note yet, the agent has not run, or the vault is unreachable, the panel shows a clear empty-or-error state instead of breaking the dashboard.
- [x] **TRV-05**: The vault location is configurable via local config (no hard-coded path), consistent with how other panels read configuration.

## Future Requirements

Deferred — valuable but not in v1.1 scope.

- **TRV-F1**: Clicking the panel opens the full destination note in Obsidian via an `obsidian://` deep link.
- **TRV-F2**: Panel surfaces additional destination metadata (best time to visit, region, themes/tags).
- **TRV-F3**: Panel shows the full photo gallery (beyond the single hero image).

## Out of Scope

Explicit boundaries for this milestone, with reasoning.

- **Writing to the vault** — dailydash reads the travel vault read-only; the scheduled agent and the local photo job own all writes. Keeps the dashboard a pure glance with no risk to vault contents.
- **Re-summarizing the note with an LLM** — the upstream agent already writes a purpose-built one-line hook; re-summarizing adds cost and latency without value.
- **Generating or fetching destination content/photos** — that is the cloud agent's and the local photo job's responsibility; dailydash only displays what already exists in the vault.
- **A multi-day / history view of past destinations** — v1.1 surfaces only today's pick; browsing history is a possible later addition (`Maps/Daily Picks.md` already exists for that).

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| TRV-01 | Phase 6 | Complete |
| TRV-02 | Phase 6 | Complete |
| TRV-03 | Phase 6 | Complete |
| TRV-04 | Phase 6 | Complete |
| TRV-05 | Phase 6 | Complete |
