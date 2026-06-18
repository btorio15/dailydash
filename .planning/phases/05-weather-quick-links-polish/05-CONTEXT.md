# Phase 5: Weather, Quick Links + Polish - Context

**Gathered:** 2026-06-17
**Status:** Ready for planning

<domain>
## Phase Boundary

Build the **Weather** panel and the **Quick Links** panel to complete the full
7-panel dashboard, and ensure all seven panels read as one cohesive, polished
layout. Requirements: WX-01, WX-02, QL-01.

In scope: the Weather panel (auto-located current conditions + today high/low +
short hourly outlook) and the Quick Links panel (configurable grid of links/tools,
including ones that open native apps), plus light polish so the two new panels
match the established design system.

Out of scope (own phases / not this milestone): weather alerts/notifications,
multi-location weather, drag-to-reorder or in-app editing of quick links,
link-usage analytics, any new panel types.
</domain>

<decisions>
## Implementation Decisions

### Weather — content & units
- **D-01:** Panel shows **current temperature + condition (icon + text) + today's high/low**, PLUS a compact **next-~12-hour hourly strip** (temp + condition per hour). (Exceeds the WX-01 minimum by adding the hourly strip — user-requested.)
- **D-02:** **Fahrenheit.** (User is US-based.) open-meteo can return °F directly via `temperature_unit=fahrenheit`.
- **D-03:** Data source is **open-meteo** (no API key, no signup) called **server-side (BFF)** — never from the browser. Map open-meteo WMO weather codes → condition icon + label (Lucide weather icons).

### Weather — location
- **D-04:** Location precedence: **IP auto-detect by default, overridden by `config.location.lat/lng` when set.** If `config.location` has lat+lng, use it; otherwise geo-locate via **ip-api.com** (server-side; HTTP-only free tier — must be called from the backend, never the browser).
- **D-05:** On location/weather fetch failure (no network, IP lookup down): render the **standard panel error state with a Retry button**, consistent with the other panels' 7-state machine. Do NOT silently fall back to a hardcoded city.

### Quick Links — layout & icons
- **D-06:** Layout is a grid of **icon-only tiles**; the link's label appears on **hover (tooltip/title)**. Mirrors the existing 3×3 grid skeleton.
- **D-07:** Icon sourcing priority per link: (1) explicit Lucide `icon` name from config if provided → (2) the site's **favicon** (for `http(s)` links) → (3) **first-letter monogram** fallback. App-scheme links have no favicon, so they fall back to config icon or monogram.
- **D-08:** Grid width: **4 columns is the natural fit** for the seeded 8 links (row 1 = the 4 web links, row 2 = the 4 app links). Ordering keeps like-links adjacent at 3 columns too. Final column count is a UI/layout decision for the UI phase, but seed order assumes the web-then-apps grouping below.

### Quick Links — app deep-links (native apps, not just websites)
- **D-09:** Quick Links support **both web URLs and native-app launches**. Behavior by URL scheme:
  - `http(s)://` → open in a **new browser tab** (`target="_blank"`, `rel="noopener noreferrer"`); icon = favicon.
  - **custom app schemes** (`spotify://`, `steam://`, `discord://`, `obsidian://`, …) → trigger the macOS protocol handler to **launch the installed app**; do **not** force a new blank tab; icon = config Lucide icon or letter monogram.
- **D-10:** The config `quickLinks[].url` validation (currently `z.string().url()` in `server/config/schemas.ts`) must be **relaxed to accept custom URL schemes** (e.g. `spotify://`, `obsidian://open`) — the strict `.url()` check may reject bare app schemes. Validate as a non-empty string that parses as a URI / matches a scheme, rather than http-only.
- **D-11:** Exact "just launch the app" URIs need **verification during implementation** (some apps require a trailing path to actually open, e.g. `steam://open/main`, `obsidian://open`). The intent (which app each opens) and base schemes are locked; researcher/planner confirms the precise launch URI per app.

### Quick Links — defaults & empty state
- **D-12:** **Seed `config.json` with these 8 links, in this order** (websites first, then apps; like-tools adjacent):
  1. **Gmail** — `https://mail.google.com` (web)
  2. **YouTube** — `https://youtube.com` (web)
  3. **GitHub** — `https://github.com` (web)
  4. **Cloudflare Workers** — `https://dash.cloudflare.com` (web)
  5. **Spotify** — `spotify://` (app — verify launch URI)
  6. **Steam** — `steam://open/main` (app)
  7. **Discord** — `discord://` (app — verify launch URI)
  8. **Obsidian** — `obsidian://` (app — verify launch URI)
- **D-13:** Empty state (when `config.quickLinks` is empty): a **helpful hint** explaining how to add links — the `config.json` path (`~/.config/dailydash/config.json`) and the `{ label, url, icon? }` shape. Turns the blank panel into onboarding rather than a dead empty box.

### Polish (cross-cutting)
- **D-14:** Both new panels must **match the established design system**: `PanelShell` anatomy (header + caption + status dot), **CSS-variable design tokens only** (no hex, no Tailwind color utilities), the **7-state panel machine** where applicable, and the entrance stagger — so all 7 panels read as one cohesive, polished dashboard. No bespoke styling that diverges from the existing panels.

### Claude's Discretion
- Exact open-meteo query params and WMO-code → icon/label mapping table.
- Precise hourly-strip length/format and how it's laid out within the small panel.
- Favicon fetch approach (e.g. Google s2 favicon service vs `/favicon.ico`) and monogram styling.
- Polling cadence (weather changes slowly — likely 10-min refetch per the TanStack pattern; quick links are config-driven and effectively static).
- Whether app-scheme tiles optionally show the brand's favicon (fetched from the brand website) instead of a monogram — a nice-to-have polish, not required.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope & requirements
- `.planning/ROADMAP.md` § "Phase 5: Weather, Quick Links + Polish" — goal, requirements (WX-01, WX-02, QL-01), success criteria.
- `.planning/PROJECT.md` — product intent (Weather: auto-detected location, today's forecast; Quick Links: configurable most-used links/tools).

### Tech / data sources (locked in CLAUDE.md)
- `CLAUDE.md` § Weather/Location — **open-meteo** (no key, lat/lng query) and **ip-api.com** (no-key geo-IP, 45 req/min, **HTTP only → backend-only**).
- `CLAUDE.md` § Recommended Stack — Lucide React icons, TanStack Query `refetchInterval`, BFF posture (no keys/HTTP-only calls in the browser).

### Existing code to match (design system + config)
- `server/config/schemas.ts` — `AppConfigSchema` already defines `quickLinks: { label, url, icon? }[]` and `location: { lat?, lng? }`. **D-10** relaxes the `url` validation for app schemes.
- `client/src/components/panels/PanelShell.tsx` — panel anatomy to reuse (header, caption row, status dot, 7-state pattern).
- `client/src/components/panels/panel-registry.ts` — `weather` (Cloud icon) and `quicklinks` (Link icon) slots already registered (currently skeletons).
- `.planning/phases/04-google-oauth-email-calendar/04-UI-SPEC.md` — the established panel UI contract (tokens, states, hover specs) to stay consistent with.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **`PanelShell`** — drop-in panel shell (header/caption/status dot); both new panels should render inside it like Email/Calendar do.
- **Panel registry** already has `weather` and `quicklinks` entries with icons and grid slots — the panels just need real components + (for weather) a provider + route.
- **Config loader** (`server/config/loader.ts`) + `AppConfigSchema` already parse `quickLinks` and `location` — Quick Links is largely a config-read + render; Weather adds a provider/route.
- **TanStack Query `useX` hook pattern** (`client/src/lib/api.ts`) + **provider `getOrFetch(ttl)` cache pattern** (e.g. `server/providers/*.ts`) — Weather should follow this (server provider with a TTL cache + a `GET /api/weather` route + a `useWeather` hook).
- **7-state panel machine** (loading/connect/reconnect/error/empty/refresh/populated) from Email/Calendar — Weather uses loading/error/populated; Quick Links uses populated/empty.

### Established Patterns
- **BFF / no secrets or HTTP-only calls in the browser** — open-meteo and ip-api.com must be called server-side. ip-api.com is HTTP-only on the free tier, so it MUST be backend.
- **CSS-variable design tokens only** (no hex, no Tailwind color utilities) — enforced across all panels (UI-REVIEW Pillar 3).
- **Entrance stagger** via `PanelMotionWrapper` — new panels inherit it automatically through the registry.

### Integration Points
- New `server/providers/weather.ts` + `server/routes/weather.ts` (register in `server/app.ts`), `client/src/components/panels/WeatherPanel.tsx`, `useWeather` in `api.ts`.
- New `client/src/components/panels/QuickLinksPanel.tsx` (reads `quickLinks` from a config route/endpoint — check whether config is already exposed to the client, e.g. via `/api/config` or similar; if not, add a minimal read).
- `DashboardGrid.tsx` branch dispatch already routes `weather`/`quicklinks` ids to `PanelShell` skeletons — swap in the real components.
- `config.json` seeding (D-12) + `schemas.ts` url-validation relax (D-10).
</code_context>

<specifics>
## Specific Ideas

- Quick Links must be able to **open native apps** (user explicitly asked re: Spotify) via custom URL schemes, not just websites — see D-09/D-10/D-11.
- Seeded link set and exact ordering are user-specified — see D-12 (web group: Gmail, YouTube, GitHub, Cloudflare Workers; app group: Spotify, Steam, Discord, Obsidian).
- Weather should include a short **hourly strip**, not just the bare current + hi/lo.
</specifics>

<deferred>
## Deferred Ideas

- Brand-favicon-for-app-tiles (show Spotify/Discord/etc. brand icon instead of a letter monogram by mapping app→website favicon) — optional polish, can revisit if monograms feel generic.
- In-app editing / drag-reorder of quick links, multi-location or alert-based weather, link usage tracking — out of scope; future phases if ever wanted.

None blocking — discussion stayed within phase scope.
</deferred>

---

*Phase: 5-weather-quick-links-polish*
*Context gathered: 2026-06-17*
