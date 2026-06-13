# Phase 1: Foundation & Design System - Context

**Gathered:** 2026-06-12
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 1 delivers the foundation every later panel inherits:

- **BFF skeleton** — Hono backend + Vite/React frontend running locally via a single start command. The browser never calls external APIs directly; everything goes through `/api/*` on the local Hono server.
- **Secrets handling** — API keys and the Google OAuth token live off the git tree.
- **Local persistence** — a `lastOpenedAt` timestamp written on each dashboard load that survives a server restart.
- **Provider contracts** — the interface shape each future panel's data provider conforms to (so Uptime, Email, Weather, etc. all plug in the same way).
- **Design system** — color tokens, typography scale, spacing, radius, shadow, light/dark theming via CSS variables, shadcn/ui + Tailwind v4 primitives, a responsive dashboard grid, and a documented motion/interaction language.
- **Polished shell** — all 7 panel slots rendered with named placeholders that reflect the final layout, so the app looks like one cohesive product from day one.

**This phase clarifies HOW to implement the above. New capabilities (the actual panel data/features) belong in Phases 2–5.**

</domain>

<decisions>
## Implementation Decisions

### Design Personality
- **D-01:** Mood is **technical & data-dense ("mission control")** — cooler tones, sharper contrast, leans into the monitoring-dashboard aesthetic. (Deliberately chosen over a softer "calm minimal" direction.)
- **D-02:** Interactive accent color is **cool blue / indigo** (buttons, links, focus rings, active states). Uptime status colors (green=up / red=down / amber=paused) are reserved and independent of the accent.
- **D-03:** Panel density is **compact & dense** — tighter spacing, more data per panel, more visible at a glance.
- **D-04:** The design system is authored **dark-first** — palette, contrast, and accents are tuned for dark mode as the canonical look; light mode is the derived alternate. Both are fully supported and switch live off the OS `prefers-color-scheme` (no manual toggle — locked by roadmap SC #4).

### Layout & Emphasis
- **D-05:** Layout is a **bento grid with varied panel sizes** — no single hero panel; panels take different sizes by how much they show (e.g., Email taller, Quick Links smaller). Importance is balanced, not dominated by one slot.
- **D-06:** The dashboard **fits one screen with no scroll** — all 7 panels sized to the viewport for a true at-a-glance morning screen. Panels show summaries; deep detail lives in the source app.
- **D-07:** Grid is **~3 columns** on a typical desktop screen. (Treat as the target; the exact responsive breakpoints are a planning/UI detail, but 3-col is the design intent for laptop/desktop.)

### Motion Language
- **D-08:** Motion is **subtle & quick** — fast fades, gentle stagger, roughly 150–250ms. Polished but never demands attention on a dense screen.
- **D-09:** The staggered entrance animation **replays on every dashboard open** (a small daily "good morning" moment) — not just first load. In-panel data refreshes must NOT re-trigger the full entrance animation.
- **D-10:** Loading states use **shimmer skeletons** — panel-shaped placeholder blocks that match real content layout, so there's no layout shift when data arrives. (Locked: skeleton/loading transitions are part of the documented motion language per roadmap SC #7.)

### Secrets & Storage (resolves a CLAUDE.md ↔ ROADMAP conflict — see note below)
- **D-11:** Secrets (UptimeRobot key, Anthropic key, Google OAuth token) live in a **plain `~/.config/dailydash/secrets.json` file**, outside the repo tree, never git-tracked. **This overrides CLAUDE.md's tech-stack recommendation of macOS Keychain (keyring-node).** Rationale: single-user tool on the owner's own machine; lowest friction; matches roadmap SC #3 exactly.
- **D-12:** App state persistence is **JSON now, SQLite later** — `~/.config/dailydash/state.json` holds `lastOpenedAt` for Phase 1 (matches roadmap SC #5). SQLite + Drizzle is **deferred to Phase 2**, where the uptime down/recovery event history actually needs queries. **Do NOT scaffold better-sqlite3/Drizzle in Phase 1**, despite CLAUDE.md listing them.
- **D-13:** Config is **split into two files**: non-secret preferences (project dirs, quick links, agent endpoints, calendar IDs, panel settings) in `~/.config/dailydash/config.json`; only keys/tokens in `secrets.json`. Keeps secrets isolated so `config.json` can be safely backed up/shared.

### Placeholder Panels (Claude discretion, confirmed direction)
- **D-14:** Each of the 7 panel slots renders its **real titled header + a representative shimmer skeleton** as its day-one placeholder, so the shell already looks like the finished product (satisfies roadmap SC #1 "named placeholder panels that reflect the final layout").

### Claude's Discretion
- Provider contract interface shape (method signatures, fetch/cache/refresh surface) — not specified by the user; planner/researcher define it so all future panels plug in uniformly.
- Exact responsive breakpoints and how 3 columns collapse on narrower widths.
- The single start command's implementation (e.g., `concurrently` running Vite + Hono per CLAUDE.md dev tools).
- Specific token values (hex, rem scale) — author dark-first per D-04; deeper visual specifics are produced by `/gsd:ui-phase 1`.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope & requirements
- `.planning/ROADMAP.md` § "Phase 1: Foundation & Design System" — authoritative goal + 7 success criteria. **Note:** SC #3 and SC #5 reference file-based `secrets.json` / `state.json`, which is the locked storage approach (see D-11, D-12).
- `.planning/REQUIREMENTS.md` — FND-01..FND-05, UX-04, UX-05, UX-08 (the requirements mapped to this phase).

### Tech stack (read WITH the override note)
- `CLAUDE.md` § "Technology Stack" / "Recommended Stack" — the locked stack (React 19, Vite 8, Hono 4, TypeScript 6, Tailwind v4, shadcn/ui, Framer Motion, TanStack Query, Zustand, Lucide). **EXCEPTIONS for Phase 1:** ignore the Keychain (keyring-node) recommendation — use file-based secrets (D-11); do NOT install better-sqlite3/Drizzle in Phase 1 — JSON state only, DB deferred to Phase 2 (D-12).

### Project intent
- `.planning/PROJECT.md` § "Constraints" / "Key Decisions" — single-user, local-only, secrets stay on owner's machine, BFF architecture.

No additional external ADRs/specs exist — requirements are fully captured in the decisions above plus the roadmap.

</canonical_refs>

<code_context>
## Existing Code Insights

**Greenfield — no application code exists yet.** This phase creates the scaffold.

### Reusable Assets
- None yet. shadcn/ui primitives will be CLI-installed (`npx shadcn@latest add`) into the repo during this phase and become the reusable component library for all later panels.

### Established Patterns
- None yet — Phase 1 *establishes* the patterns (design tokens, provider contract, panel shell, motion language) that Phases 2–5 inherit. The design system created here is the single visual source of truth; every later phase runs `/gsd:ui-phase N` to inherit from it.

### Integration Points
- The provider-contract interface and the `/api/*` Hono route convention defined here are the seams every future panel connects through.
- `~/.config/dailydash/{config.json, secrets.json, state.json}` is the local data layer all panels read configuration/secrets from.

</code_context>

<specifics>
## Specific Ideas

- "Mission control" is the guiding metaphor: a dense, technical, dark-first monitoring surface — not a soft/airy lifestyle dashboard.
- Uptime is the core value, but the user chose NOT to make it a visual hero — balanced bento grid instead. Prominence comes from being always-present and reliable, not from size.
- The daily-open entrance animation is intentional emotional design (a "good morning" beat), kept subtle so it never becomes annoying on repeat.

</specifics>

<deferred>
## Deferred Ideas

- **SQLite + Drizzle persistence layer** — deferred to **Phase 2**, introduced when the uptime down/recovery event history ("since you last opened it" digest) needs real queries. Foundation stays JSON-only.
- No scope-creep ideas surfaced — discussion stayed within the foundation + design-system boundary.

</deferred>

---

*Phase: 1-Foundation & Design System*
*Context gathered: 2026-06-12*
