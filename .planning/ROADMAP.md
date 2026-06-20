# Roadmap: dailydash

## Milestones

- ✅ **v1.0 MVP** — Phases 1-5 (shipped 2026-06-19)
- **v1.1 Travel Destination Panel** — Phase 6 (active)

## Phases

<details>
<summary>✅ v1.0 MVP (Phases 1-5) — SHIPPED 2026-06-19</summary>

- [x] Phase 1: Foundation & Design System (3/3 plans) — completed 2026-06-13
- [x] Phase 2: Uptime Panel (5/5 plans) — completed 2026-06-16
- [x] Phase 3: Filesystem Panels (5/5 plans) — completed 2026-06-17
- [x] Phase 4: Google OAuth + Email + Calendar (6/6 plans) — completed 2026-06-17
- [x] Phase 5: Weather, Quick Links + Polish (3/3 plans) — completed 2026-06-19

Full detail archived in [`milestones/v1.0-ROADMAP.md`](./milestones/v1.0-ROADMAP.md).
Requirements archived in [`milestones/v1.0-REQUIREMENTS.md`](./milestones/v1.0-REQUIREMENTS.md).

</details>

### v1.1 — Travel Destination Panel

- [ ] **Phase 6: Today's Destination Panel** — Full-stack travel panel: BFF route resolves today's pick from the Obsidian vault, serves the hero image, React card renders city/country/hook with graceful empty/error states

Plans:
- [ ] 06-01-PLAN.md — Backend slice: vaultPath config + provider (parsers/slug/degrade) + JSON & guarded image routes (test-first)
- [ ] 06-02-PLAN.md — Frontend slice: useDestination hook + TodaysDestinationPanel (6 states, full-bleed postcard)
- [ ] 06-03-PLAN.md — Layout wiring: register panel + place tall hero in col 3, move Agents to col 1, resequence stagger

## Phase Details

### Phase 6: Today's Destination Panel
**Goal**: Users can see today's travel destination — city, country, and the agent-written hook — in a polished panel on the dashboard, backed by a vault-reading BFF route and a served hero image.
**Depends on**: Phase 3 (filesystem-panel pattern established), Phase 5 (full 7-panel layout complete)
**Milestone**: v1.1
**Mode**: mvp
**Requirements**: TRV-01, TRV-02, TRV-03, TRV-04, TRV-05
**Success Criteria** (what must be TRUE):
  1. User opens the dashboard and sees a "Today's Destination" card showing the day's city, country, and the one-line hook the upstream agent wrote — resolved live from `_meta/run-status.md` in the Obsidian vault.
  2. The card displays the destination's hero image (`Attachments/<slug>-1.jpg` served through the BFF); if the image file does not exist yet, the card degrades gracefully to a text-only layout without visual breakage.
  3. Opening the dashboard on a new day always shows that day's pick — the panel refreshes on the normal polling cycle and never shows yesterday's destination after midnight.
  4. When the vault is unreachable, the agent has not run yet, or the destination note is missing, the panel shows a clear, non-breaking empty/error state that does not affect any other panel.
  5. The vault path (`/Users/bentorio/Documents/ObsidianVault`) is read from local config — changing the config value immediately reroutes the BFF without a code change.
**Plans**: 3 plans
**UI hint**: yes

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Foundation & Design System | v1.0 | 3/3 | Complete | 2026-06-13 |
| 2. Uptime Panel | v1.0 | 5/5 | Complete | 2026-06-16 |
| 3. Filesystem Panels | v1.0 | 5/5 | Complete | 2026-06-17 |
| 4. Google OAuth + Email + Calendar | v1.0 | 6/6 | Complete | 2026-06-17 |
| 5. Weather, Quick Links + Polish | v1.0 | 3/3 | Complete | 2026-06-19 |
| 6. Today's Destination Panel | v1.1 | 0/3 | Not started | - |
