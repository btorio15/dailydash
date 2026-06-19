# Project Retrospective

*A living document updated after each milestone. Lessons feed forward into future planning.*

## Milestone: v1.0 — MVP

**Shipped:** 2026-06-19
**Phases:** 5 | **Plans:** 22 | **Commits:** 215 | **Scale:** ~16,000 LOC TS/TSX, 225 files

### What Was Built
- A local-only morning dashboard (Hono BFF + Vite/React) unifying 7 panels: uptime, agents, email, project notes, weather, calendar, quick links.
- Core value delivered first: live UptimeRobot status + "since you last opened it" down/recovery digest with a 60s backend cache.
- A shared design system (CSS-variable tokens, typography/spacing scale, OS light/dark theming, shadcn/ui + Tailwind v4, Framer Motion motion language, responsive bento grid) established up front in Phase 1 and inherited by every panel.
- Google OAuth (refresh token → macOS Keychain, access token → SQLite/Drizzle, auto-refresh) backing Gmail triage and today's Calendar.

### What Worked
- **Core-value-first sequencing.** Shipping the uptime panel end-to-end in Phase 2 proved the full frontend→BFF→external-API→cache→panel loop early, de-risking every later panel.
- **Design system as a first-class Phase 1 deliverable.** Elevating UX-08 up front meant no retrofitting — all panels used tokens from day one, and cohesion polish in Phase 5 was light.
- **Provider contract + Wave 0 TDD.** A single `PanelProvider<T>` contract and RED→GREEN test stubs per wave made each new panel a predictable copy-of-the-last-one (weather mirrored calendar, etc.).
- **Risk isolation.** Filesystem-only panels (Phase 3) proved the provider pattern with zero OAuth risk before the highest-risk OAuth phase (Phase 4).

### What Was Inefficient
- **Email and Calendar needed post-phase reworks.** Phase 4 shipped functional panels, but 4 quick-tasks + several `fast` fixes followed (unread windowing, pinning, scroll/clip/overlay issues). The first cut of a content-dense, scrollable panel under-specified its layout edge cases.
- **Verification sign-off lagged execution.** Phases 03/04/05 VERIFICATION.md stayed at `human_needed` even though live browser verification happened — the formal sign-off step wasn't closed in-flow, surfacing as deferred items at milestone close.
- **Quick-task status tracking drifted.** 5 quick-task directories shipped code but never had their status files finalized.

### Patterns Established
- **BFF, no browser→external calls ever.** All `/api/*` served locally; secrets off-disk in `~/.config/dailydash/` + Keychain.
- **`PanelProvider<T>` + `getOrFetch(ttl)` cache + `PanelResponse` envelope** as the universal panel backend shape.
- **TanStack Query hook per panel** (`refetchInterval` tuned per data volatility); static query keys except uptime (keyed on `lastOpenedAt`).
- **Degrade-don't-crash** for filesystem reads — Zod-validate per item, render an "unreadable" row instead of failing the panel.
- **CSS-variable tokens only** — no hard-coded hex/magic numbers anywhere in the shell.

### Key Lessons
1. **Spec scrollable/content-dense panels' layout edge cases before building** — clipping, clamping, hover overlays, and scrollbar behavior caused the most rework this milestone.
2. **Close the verification sign-off in the same flow as execution**, not as a deferred step — otherwise milestone close inherits a backlog of `human_needed` artifacts.
3. **Core-value-first + design-system-first is a strong opening pair** — repeat it: prove the riskiest end-to-end loop and the visual foundation before fanning out features.
4. **Mirror-the-last-panel works** once the provider/hook/panel contract is stable — keep that contract stable across milestones.

### Cost Observations
- Model mix: not instrumented this milestone.
- Notable: high `fast`/quick-task churn concentrated in the email panel — a signal to invest more in upfront layout specs for dense panels.

---

## Cross-Milestone Trends

### Process Evolution

| Milestone | Phases | Plans | Key Change |
|-----------|--------|-------|------------|
| v1.0 | 5 | 22 | Established GSD phase/wave flow; core-value-first + design-system-first sequencing |

### Cumulative Quality

| Milestone | LOC (TS/TSX) | Panels | Zero-Dep Additions |
|-----------|--------------|--------|--------------------|
| v1.0 | ~16,000 | 7/7 | open-meteo, ip-api (no-key services) |

### Top Lessons (Verified Across Milestones)

1. *(Pending second milestone to cross-validate.)*
