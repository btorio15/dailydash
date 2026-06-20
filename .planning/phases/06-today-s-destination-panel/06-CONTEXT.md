# Phase 6: Today's Destination Panel - Context

**Gathered:** 2026-06-20
**Status:** Ready for planning

<domain>
## Phase Boundary

Deliver an 8th dashboard panel — **"Today's Destination"** — that surfaces the daily travel-destination note an external scheduled agent writes into the owner's Obsidian vault each night. The panel shows a hero image, city/country, and the agent-written one-line hook. The backend reads the vault filesystem **read-only** via the existing BFF (same pattern as the v1.0 Project Notes / Agents panels) and serves the hero image to the browser through a new backend route.

In scope: TRV-01…TRV-05 (see REQUIREMENTS.md). Out of scope: writing to the vault, LLM re-summarization, generating/fetching content or photos, multi-day history view, `obsidian://` click-through (deferred — TRV-F1).
</domain>

<decisions>
## Implementation Decisions

### Card look — Full-bleed postcard
- **D-01:** The card is a **full-bleed postcard** — the hero image fills the entire tile; city/country + the hook are overlaid at the bottom over a dark gradient scrim (bottom) for legibility. A subtle top scrim keeps the PanelShell header (icon + "TODAY'S DESTINATION" label + refresh) legible over the image. This look was chosen from a rendered mockup (variant A); see Specific Ideas.
- **D-02:** Overlaid text styling: city in white bold (~18px) with `, Country` in a lighter weight; hook in ~12.5px light over the scrim, clamped to ~3 lines. All other styling via existing CSS tokens (no hard-coded colors except the white-on-image text + scrim gradients).

### Panel size & placement
- **D-03:** The panel is a **tall hero** tile. NOTE: `DashboardGrid.tsx` is NOT a row-span CSS grid — it is **three independent flex columns**, each filling 100dvh, where panels size by `flex` weight. "Tall 1×2" is therefore implemented as a **higher flex weight** (e.g. `flex: '2 1 0'`) sharing its column with one or two lighter panels — exactly how Email (`2 1 0`) is the tall anchor of column 2.
- **D-04:** **LOCKED placement** (user-directed). The Destination panel is a **tall hero in column 3** at `flex: '2 1 0'`, sitting **below Weather**, and **Agents moves to column 1**:
  - **Col 1:** Uptime (`0 0 auto`) → Notes (`1 1 0`) → **Agents (`1 1 0`)** *(moved from col 3)*
  - **Col 2:** Email (`2 1 0`) → Calendar (`1 1 0`) — unchanged
  - **Col 3:** Weather (`1 1 0`) → **Destination (`2 1 0`, hero)** → QuickLinks (`1 1 0`)
  - This gives Destination ~half of column 3 (real hero height) with no other reshuffling. Edit the `COLUMNS` array in `client/src/components/layout/DashboardGrid.tsx`. Destination is the 8th panel (staggerIndex after the existing 7; renumber stagger so the entrance order still flows column-by-column / top-to-bottom).

### Freshness policy
- **D-05:** **Always show the newest available pick** in the vault — resolve it from `_meta/run-status.md` (`destination:` field) and fall back to the top line of `Maps/Daily Picks.md` if run-status is missing/unreadable. **No date/staleness badge** — keep it simple. (The overnight agent means "newest" is effectively "today's" on a normal morning.)

### Image handling (TRV-02)
- **D-06:** The hero image is served **through the backend** from the vault's `Attachments/<slug>-1.jpg`, where `slug` = note title lowercased, comma dropped, spaces→hyphens (e.g. "Valletta, Malta" → `valletta-malta`). The browser never reads the vault filesystem directly (BFF). A new backend route streams/serves the image file; planner decides the exact mechanism (Hono `serveStatic` scoped to the vault Attachments dir, or a dedicated stream route). **Path-traversal guard required** — only serve files resolved within the configured vault's `Attachments/` directory.
- **D-07:** If the hero image file does not exist yet (the local Mac photo job runs *after* the cloud agent, so a note can briefly exist with no image), the card **degrades gracefully to a text-only layout** — solid card background (no full-bleed image), city/country + hook still shown. No broken image.

### Empty / error states (TRV-04)
- **D-08:** When there is **no usable note at all** (no run-status + no destination note), the panel shows a friendly empty state — a "Today's pick is brewing" message (placeholder copy, refine at build) rather than a broken or blank card.
- **D-09:** When the **vault is unreachable / misconfigured / a read throws**, degrade-don't-crash (the established D-10 pattern): the provider returns null data with an `error`, the panel shows a non-breaking error state, and **no other panel is affected**.

### Data parsing
- **D-10:** Reuse the hand-rolled frontmatter parser pattern from `server/providers/notes.ts` (no new dependency — repo has no `gray-matter`/`yaml`). City/country come from the note: prefer the `title` frontmatter field + the `country` wikilink (strip `[[ ]]`), or parse the `# City, Country` H1 / filename as fallback. The **hook** is the first `>` blockquote line in the note body (NOT frontmatter).

### Claude's Discretion
- Column placement in the grid (D-04); exact image-serving mechanism (D-06); precise empty/error copy and skeleton design (D-08); scrim opacity/gradient tuning and hook line-clamp count — all left to plan/UI-spec, guided by the mockup and design system.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase planning inputs
- `.planning/REQUIREMENTS.md` — TRV-01…TRV-05 (the locked requirements) + Out of Scope.
- `.planning/ROADMAP.md` — Phase 6 goal + success criteria.
- `.planning/phases/06-today-s-destination-panel/mockup/mockup.html` — the approved visual mockup (variant A, full-bleed postcard, tall). The chosen look.

### Reusable code patterns (BFF filesystem-panel pattern)
- `server/providers/types.ts` — `PanelProvider<TData>` interface + `PanelResponse<TData>` envelope; the contract the new `destination` provider implements.
- `server/providers/notes.ts` — closest analog: filesystem provider reading config-driven paths + the hand-rolled frontmatter parser (`parseStateMd`, ~lines 33–139). Model for the destination provider and `getOrFetch(0)`.
- `server/providers/agents.ts` — second filesystem-provider analog (degrade-don't-crash per-item).
- `server/routes/notes.ts` — route model (GET, try/catch, returns `PanelResponse` envelope).
- `server/app.ts` — where routes are wired (`app.route('/api', <route>)`); also CORS/dev-proxy config relevant to image serving.
- `server/config/schemas.ts` + `server/config/loader.ts` — add the configurable `vaultPath` field here (Zod); loader reads `~/.config/dailydash/config.json` with `DAILYDASH_CONFIG_DIR` test override.
- `client/src/components/panels/PanelShell.tsx` — shared panel wrapper (header/caption/refresh/loading/error).
- `client/src/components/panels/ProjectNotesPanel.tsx` — simple panel component model.
- `client/src/components/panels/panel-registry.ts` — register the new panel (id, label, icon `MapPin`, grid span, stagger index).
- `client/src/components/layout/DashboardGrid.tsx` — add component to `PANEL_COMPONENTS` + edit the `COLUMNS` flex-stack array per D-04 (Destination as col-3 anchor `flex: '2 1 0'`, Agents moved to col 1). NOT a row-span grid — "tall" = flex weight.
- `client/src/lib/api.ts` — add `fetchDestination()` + `useDestination()` (TanStack Query, refetchInterval 60s, staleTime 0, static query key — no dynamic param).
- `client/src/index.css` — design tokens (dark/light); the mockup uses these verbatim.
- `server/routes/notes.test.ts` + `server/providers/agents.test.ts` — vitest harness model (`mkdtempSync` + `DAILYDASH_CONFIG_DIR` + `vi.resetModules()` + dynamic import).

### Vault data shape (read-only source)
- `/Users/bentorio/Documents/ObsidianVault/` — vault root (the default `vaultPath`).
  - `_meta/run-status.md` — `destination: <City>, <Country>` + `last_run_utc:` (primary "today's pick" pointer).
  - `Maps/Daily Picks.md` — newest-first dated index (fallback pointer).
  - `Destinations/<City>, <Country>.md` — the note: frontmatter (title, country/continent wikilinks, region, best_seasons[], tags[], created, source) + a `>` hook blockquote + sections.
  - `Attachments/<slug>-1.jpg` — hero image (`-2.jpg` = gallery, unused in v1.1).

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **Provider contract** (`server/providers/types.ts`): implement `PanelProvider<DestinationData>`; return the `PanelResponse` envelope. Use `getOrFetch(0)` — no cache, filesystem reads are cheap (matches notes/agents).
- **Frontmatter parser** (`server/providers/notes.ts`): hand-rolled, zero-dep; extend/copy its approach for the destination note. No new package needed.
- **PanelShell** + **panel-registry** + **DashboardGrid**: the entire panel-mounting path already exists; the new panel slots in additively (no conditional unmounts — prop-threading pattern).
- **Test harness**: `mkdtempSync` + `DAILYDASH_CONFIG_DIR` env override + `vi.resetModules()` + dynamic import — write provider + route tests against a temp fixture vault.

### Established Patterns
- **BFF / no direct browser→filesystem or browser→external calls** — the image MUST be served through a backend route; the browser only hits `/api/...`.
- **Degrade-don't-crash (D-10)** — missing/partial/unreadable files produce null fields + error, never a thrown panel.
- **Tokens-only styling** — all colors/spacing/radius via `client/src/index.css` custom properties (the white-on-image text + scrim gradients are the one intentional exception, scoped to this panel).
- **Static query key** (like `useNotes`/`useAgents`) — no `lastOpenedAt`/dynamic param (unlike `useUptime`).

### Integration Points
- **NEW:** `server/providers/destination.ts`, `server/routes/destination.ts` (panel data + hero-image serving), `client/src/components/panels/TodaysDestinationPanel.tsx`, `useDestination()` in `client/src/lib/api.ts`.
- **MODIFIED (additive):** `server/app.ts` (wire route), `server/config/schemas.ts` (add `vaultPath`), `panel-registry.ts` + `DashboardGrid.tsx` (register + place panel).
- **No static-file middleware exists today** — image serving is genuinely new; needs a path-traversal-safe route scoped to `<vaultPath>/Attachments/`.

</code_context>

<specifics>
## Specific Ideas

- The chosen look is **variant A (full-bleed postcard)** from the rendered mockup at `.planning/phases/06-today-s-destination-panel/mockup/mockup.html` — "full bleed looks perfect" (user). Photo fills the tile, city + hook overlaid over a bottom gradient scrim, tall 1×2 footprint.
- Reference rendering: the Valletta, Malta example — city "Valletta, Malta", hook "The world's smallest EU capital packs six centuries of Baroque grandeur, crusader knights, and Caravaggio masterpieces into one golden-stone peninsula."
- Empty-state voice: light/warm (mockup used "Today's pick is brewing") — refine at build.
</specifics>

<deferred>
## Deferred Ideas

- **Click panel → open the full note in Obsidian** (`obsidian://` deep link) — TRV-F1, Future. Not in v1.1.
- **Stale/"from <date>" badge** — mocked and considered; user chose "always newest, no badge." Revisit only if late/failed runs become a real annoyance.
- **Extra metadata** (best time to visit, region, themes/tags) — TRV-F2, Future.
- **Photo gallery beyond the hero** (`<slug>-2.jpg` etc.) — TRV-F3, Future.
- **Multi-day history view** of past destinations (`Maps/Daily Picks.md` already supports it) — out of scope for v1.1.

None of these block Phase 6.
</deferred>

---

*Phase: 6-Today's Destination Panel*
*Context gathered: 2026-06-20*
