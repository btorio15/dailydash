# Phase 5: Weather, Quick Links + Polish — Research

**Researched:** 2026-06-17
**Domain:** Weather panel (open-meteo + ip-api.com BFF), Quick Links panel (config-driven, app-scheme URIs, favicon), layout polish
**Confidence:** HIGH (API surface verified via official docs; codebase patterns confirmed by direct file reads)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Panel shows current temperature + condition (icon + text) + today's high/low + next-~12-hour hourly strip (temp + condition per hour).
- **D-02:** Fahrenheit. open-meteo returns °F directly via `temperature_unit=fahrenheit`.
- **D-03:** Data source is open-meteo (no API key) called server-side (BFF). Map WMO weather codes to Lucide icons.
- **D-04:** Location precedence: IP auto-detect by default, overridden by `config.location.lat/lng` when set. ip-api.com is HTTP-only on the free tier — must be backend-only.
- **D-05:** On location/weather fetch failure: render standard panel error state with Retry button. Do NOT silently fall back to a hardcoded city.
- **D-06:** Quick Links layout: icon-only tiles; label appears on hover (tooltip/title). Mirrors existing 3×3 grid skeleton.
- **D-07:** Icon sourcing priority: (1) explicit Lucide `icon` name from config, (2) site favicon for http(s) links, (3) first-letter monogram fallback. App-scheme links fall back to config icon or monogram.
- **D-08:** Grid width: 4 columns is natural fit for 8 seeded links.
- **D-09:** Quick Links support both web URLs and native-app launches. http(s):// → new browser tab (target="_blank" rel="noopener noreferrer"). Custom app schemes → trigger macOS protocol handler without forcing a new blank tab.
- **D-10:** `quickLinks[].url` validation in `server/config/schemas.ts` must be relaxed to accept custom URL schemes. Validate as non-empty string that parses as a URI, not http-only.
- **D-11:** Exact "just launch the app" URIs need verification during implementation. Base schemes are locked; precise launch URI per app is confirmed here (see below).
- **D-12:** Seed `config.json` with 8 links in order: Gmail, YouTube, GitHub, Cloudflare Workers (web); Spotify, Steam, Discord, Obsidian (apps).
- **D-13:** Empty state: helpful hint explaining config.json path and `{ label, url, icon? }` shape.
- **D-14:** Both new panels must match the established design system: `PanelShell` anatomy, CSS-variable tokens only, 7-state panel machine, entrance stagger.

### Claude's Discretion
- Exact open-meteo query params and WMO-code → icon/label mapping table.
- Precise hourly-strip length/format and how it is laid out within the small panel.
- Favicon fetch approach and monogram styling.
- Polling cadence (weather: 10-min; quick links: static/infinite).
- Whether app-scheme tiles optionally show brand favicon instead of monogram.

### Deferred Ideas (OUT OF SCOPE)
- Brand-favicon-for-app-tiles (optional polish, not required).
- In-app editing / drag-reorder of quick links, multi-location or alert-based weather, link usage tracking.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| WX-01 | User sees current temperature and conditions for their auto-detected location | open-meteo `current=temperature_2m,weather_code` + ip-api.com geo-IP; WMO code → Lucide icon mapping |
| WX-02 | User sees today's high and low | open-meteo `daily=temperature_2m_max,temperature_2m_min`; `forecast_days=1` is sufficient |
| QL-01 | User sees a grid of configurable quick links that open in a new tab | `loadConfig().quickLinks` already parsed; new GET /api/config or pass through existing config route; URL scheme dispatch for app links |
</phase_requirements>

---

## Summary

Phase 5 completes the dashboard by building two new panels and ensuring all seven panels read as one cohesive layout.

**Weather panel** is a pure data-fetch panel: the backend calls ip-api.com (HTTP-only free tier, 45 req/min) to resolve the server's outbound IP to lat/lng, then calls open-meteo with those coordinates to get current conditions, today's high/low, and the next 12 hourly slots. The backend caches the result for 10 minutes (matching the calendar poll cadence) and exposes `GET /api/weather`. The client uses `useWeather` (TanStack Query, `refetchInterval: 600_000`). WMO weather codes map to Lucide icons (Sun, Cloud, CloudRain, CloudSnow, etc.) and human labels. No API key required for either service.

**Quick Links panel** is essentially config-driven rendering with zero server state: the client reads `quickLinks` from a new `GET /api/config` endpoint (the config is already parsed by `loadConfig()`; the route just exposes the public fields). Each tile renders an icon (Lucide from config > favicon via Google s2 service > monogram fallback) and a Radix Tooltip for the label. Anchor behavior branches on URL scheme: `http(s)://` → `target="_blank"`, custom schemes (spotify://, steam://, discord://, obsidian://) → bare `href` click with no `target` (browser hands off to macOS protocol handler). The Zod validator for `url` must be relaxed from `z.string().url()` to `z.string().min(1)` (or a custom regex that accepts custom schemes).

**Polish** is zero-new-infrastructure: both panels are registered in `panel-registry.ts` (stagger index 2 and 6 respectively) and both `DashboardGrid.tsx` branches currently fall through to the generic PanelShell skeleton. The planner's sole task is replacing those fallthrough cases with `<WeatherPanel />` and `<QuickLinksPanel />`, exactly as was done for UptimePanel, AgentsPanel, EmailPanel, CalendarPanel.

**Primary recommendation:** Follow the CalendarProvider/calendarRoute/useCalendar/CalendarPanel chain exactly — it is the cleanest analog and the most recently reviewed code. Weather is simpler (no OAuth, no mutations). Quick Links has no server provider at all — it reads config.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Geo-IP resolution (lat/lng from server IP) | API / Backend | — | ip-api.com is HTTP-only on free tier; browser cannot call it over HTTPS. Must be BFF. |
| Weather data fetch (open-meteo) | API / Backend | — | BFF posture: no direct browser-to-external-API calls. Also hides any future key if open-meteo adds one. |
| Weather caching (10-min TTL) | API / Backend | — | `getOrFetch(600_000)` singleton cache pattern, identical to CalendarProvider. |
| WMO code → icon/label mapping | Frontend (Client) | — | Presentational transform; the backend returns raw WMO codes, the client renders the correct Lucide icon. |
| Config reading (quickLinks, location) | API / Backend | — | `loadConfig()` already does this; a new `/api/config` route exposes the public (non-secret) config fields to the client. |
| Quick Links rendering (tiles, icons, tooltips) | Frontend (Client) | — | Pure render; no data fetching beyond reading config once on mount. |
| Favicon fetching | Browser / Client | — | `<img src="https://www.google.com/s2/favicons?domain=...">` loads client-side; no server proxy needed (Google's CDN, standard img tag). |
| App-scheme protocol dispatch | Browser / Client | — | macOS protocol handler triggered by clicking an `<a href="spotify://...">` — browser OS-level; no server involvement. |
| DashboardGrid branch dispatch | Frontend (Client) | — | Replace two generic PanelShell fallthrough cases with real panel components. |

---

## Standard Stack

Phase 5 introduces **no new packages**. Every dependency is already installed and listed in CLAUDE.md. The research below confirms the exact APIs and usage patterns.

### Core (all already installed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| React 19 | 19.2.7 | Component tree | Project standard |
| Hono 4 | 4.12.25 | Backend route for GET /api/weather, GET /api/config | Project standard |
| TanStack Query 5 | 5.101.0 | `useWeather` hook, `refetchInterval: 600_000` | Project standard for all panel hooks |
| Lucide React | (with shadcn) | Weather condition icons (Sun, Cloud, CloudRain, etc.); Quick Links Lucide icon from config | Project standard |
| shadcn Tooltip | already installed | Quick Links label-on-hover (D-06) | Already in `client/src/components/ui/tooltip.tsx` |
| Tailwind v4 + CSS tokens | 4.3.1 | Styling via CSS variables only — no hex, no Tailwind color utilities | Project standard (D-14) |

### External Services (no npm packages — plain `fetch`)
| Service | Auth | Endpoint | Notes |
|---------|------|----------|-------|
| `open-meteo` | None | `https://api.open-meteo.com/v1/forecast` | Free, no API key, 10K calls/day. Call from backend. [VERIFIED: official docs open-meteo.com/en/docs] |
| `ip-api.com` | None | `http://ip-api.com/json` | Free, 45 req/min, **HTTP-only** on free tier — MUST be backend-only. Returns `lat`, `lon`, `timezone`, `city`. [VERIFIED: ip-api.com/docs/api:json] |
| Google S2 favicon | None | `https://www.google.com/s2/favicons?domain=<host>&sz=32` | Client-side `<img>` tag; redirects to t1.gstatic.com CDN. No CORS issues for img tags. [CITED: dev.to/simplr_sh/google-api-to-fetch-favicons-for-any-domain] |

### Package Legitimacy Audit

> Phase 5 installs **no new npm packages**. All required libraries were installed in Phases 1-4 and are present in the repo. The Google S2 favicon service and open-meteo/ip-api.com are external HTTP APIs — no npm package, no install required.

| Package | Status | Note |
|---------|--------|------|
| (no new packages) | N/A | All stack already in place |

---

## Architecture Patterns

### System Architecture Diagram

```
Browser (React)
  │
  ├── useWeather() [TanStack Query, refetchInterval: 600_000]
  │     │
  │     └── GET /api/weather  ──► WeatherProvider.getOrFetch(600_000)
  │                                  │
  │                                  ├── [cache miss] → ip-api.com/json  (HTTP, server-side)
  │                                  │     lat/lon → open-meteo/v1/forecast (HTTPS)
  │                                  │     returns WeatherData
  │                                  └── [cache hit, TTL 10 min] → return cachedData
  │
  ├── useConfig() [TanStack Query, staleTime: Infinity]
  │     │
  │     └── GET /api/config  ──► loadConfig() → return { quickLinks, location }
  │
  └── WeatherPanel, QuickLinksPanel
        ├── WeatherPanel: renders current temp + condition + hi/lo + hourly strip
        └── QuickLinksPanel: renders icon-only tiles with Tooltip labels
              ├── http(s) links: <a target="_blank" rel="noopener noreferrer">
              ├── custom-scheme links: <a href="spotify://..."> (no target, no window.open)
              └── icon resolution: Lucide config icon > <img s2 favicon> > monogram
```

### Recommended Project Structure (new files only)

```
server/
├── providers/
│   └── weather.ts          # WeatherProvider: ip-api → open-meteo → WeatherData
├── routes/
│   ├── weather.ts           # GET /api/weather
│   └── config.ts            # GET /api/config (public config fields only)
client/src/
├── components/panels/
│   ├── WeatherPanel.tsx     # Replaces fallthrough in DashboardGrid
│   └── QuickLinksPanel.tsx  # Replaces fallthrough in DashboardGrid
└── lib/
    └── api.ts               # Add useWeather(), useConfig()
server/
└── app.ts                   # Register weatherRoute, configRoute
server/config/
└── schemas.ts               # Relax quickLinks[].url from z.string().url() to z.string().min(1)
```

### Pattern 1: WeatherProvider — mirrors CalendarProvider exactly

`CalendarProvider` is the correct analog: same `PanelProvider<T>` interface, same `getOrFetch(maxAgeMs)` TTL cache, same singleton export, same `fetch()` → `cachedData` pattern.

```typescript
// Source: server/providers/calendar.ts (direct codebase read)
export class WeatherProvider implements PanelProvider<WeatherData> {
  readonly id = 'weather'
  lastFetchedAt: Date | null = null
  private cachedData: WeatherData | null = null

  async fetch(): Promise<WeatherData> {
    const config = loadConfig()

    // Location precedence: config overrides IP auto-detect (D-04)
    let lat: number, lon: number, timezone: string
    if (config.location?.lat != null && config.location?.lng != null) {
      lat = config.location.lat
      lon = config.location.lng
      timezone = 'auto' // let open-meteo resolve from coordinates
    } else {
      // IP auto-detect — HTTP-only free tier; MUST be called from backend (D-04)
      const geoRes = await fetch('http://ip-api.com/json?fields=status,lat,lon,timezone')
      if (!geoRes.ok) throw new Error('Geo-IP lookup failed')
      const geo = await geoRes.json() as { status: string; lat: number; lon: number; timezone: string }
      if (geo.status !== 'success') throw new Error('Geo-IP lookup failed')
      lat = geo.lat
      lon = geo.lon
      timezone = geo.timezone
    }

    // open-meteo fetch — no API key [VERIFIED: open-meteo.com/en/docs]
    const url = new URL('https://api.open-meteo.com/v1/forecast')
    url.searchParams.set('latitude', String(lat))
    url.searchParams.set('longitude', String(lon))
    url.searchParams.set('current', 'temperature_2m,weather_code')
    url.searchParams.set('daily', 'temperature_2m_max,temperature_2m_min,weather_code')
    url.searchParams.set('hourly', 'temperature_2m,weather_code')
    url.searchParams.set('temperature_unit', 'fahrenheit')  // D-02
    url.searchParams.set('timezone', timezone)
    url.searchParams.set('forecast_days', '2')  // today + buffer for hourly look-ahead

    const wxRes = await fetch(url.toString())
    if (!wxRes.ok) throw new Error(`open-meteo HTTP error: ${wxRes.status}`)
    const wx = await wxRes.json() as OpenMeteoResponse

    this.lastFetchedAt = new Date()
    this.cachedData = mapToWeatherData(wx)
    return this.cachedData
  }

  async getOrFetch(maxAgeMs: number): Promise<WeatherData> {
    const now = Date.now()
    if (this.cachedData && this.lastFetchedAt && now - this.lastFetchedAt.getTime() < maxAgeMs) {
      return this.cachedData
    }
    return this.fetch()
  }
}

export const weatherProvider = new WeatherProvider()
```

**[VERIFIED: server/providers/calendar.ts — direct codebase read]**

### Pattern 2: weatherRoute — mirrors calendarRoute exactly

```typescript
// Source: server/routes/calendar.ts (direct codebase read)
export const weatherRoute = new Hono()

weatherRoute.get('/weather', async (c) => {
  const response: PanelResponse<WeatherData> = { data: null, lastFetchedAt: null, error: null }
  try {
    const data = await weatherProvider.getOrFetch(600_000) // 10-min TTL
    response.data = data
    response.lastFetchedAt = weatherProvider.lastFetchedAt?.toISOString() ?? null
  } catch (err) {
    response.error = err instanceof Error ? err.message : 'Unknown error'
  }
  return c.json(response)
})
```

**[VERIFIED: server/routes/calendar.ts — direct codebase read]**

### Pattern 3: GET /api/config route — minimal, public fields only

Quick Links needs `quickLinks[]` from the config. A new minimal route exposes only the non-secret config fields. No provider needed — `loadConfig()` is synchronous and cheap.

```typescript
// New file: server/routes/config.ts
export const configRoute = new Hono()

configRoute.get('/config', (c) => {
  const config = loadConfig()
  // Return only the public (non-secret) subset
  return c.json({
    quickLinks: config.quickLinks,
    location: config.location,
  })
})
```

Register in `server/app.ts`: `app.route('/api', configRoute)`.

**[ASSUMED]** — Route shape is new, follows the Hono pattern confirmed in codebase.

### Pattern 4: useWeather and useConfig hooks — mirror useCalendar

```typescript
// Source: client/src/lib/api.ts (direct codebase read)
export function useWeather() {
  return useQuery({
    queryKey: ['weather'],
    queryFn: fetchWeather,
    refetchInterval: 600_000,  // 10-min cadence (weather changes slowly)
    staleTime: 590_000,
  })
}

export function useConfig() {
  return useQuery({
    queryKey: ['config'],
    queryFn: fetchConfig,
    staleTime: Infinity,       // config.json doesn't change at runtime
    refetchOnWindowFocus: false,
  })
}
```

**[VERIFIED: client/src/lib/api.ts — useCalendar pattern; useConfig staleTime follows useLabels pattern]**

### Pattern 5: DashboardGrid branch dispatch — extend existing if-chain

```typescript
// Source: client/src/components/layout/DashboardGrid.tsx (direct codebase read)
// Current fallthrough for weather and quicklinks goes to generic PanelShell skeleton.
// Replace:
panel.id === 'weather' ? (
  <WeatherPanel />
) : panel.id === 'quicklinks' ? (
  <QuickLinksPanel />
) : (
  <PanelShell ...>{<SkeletonComponent />}</PanelShell>
)
```

**[VERIFIED: client/src/components/layout/DashboardGrid.tsx — direct codebase read]**

### Pattern 6: Quick Links anchor behavior by URL scheme (D-09)

```typescript
// Branch on URL scheme in QuickLinksPanel
const isWebUrl = (url: string) => url.startsWith('http://') || url.startsWith('https://')

// In render:
<a
  href={link.url}
  {...(isWebUrl(link.url) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
  // No window.open() — just the href; macOS protocol handler takes over for app schemes
>
  {/* icon tile */}
</a>
```

**[VERIFIED: D-09 from 05-CONTEXT.md]**

### Anti-Patterns to Avoid

- **Calling ip-api.com from the browser:** The free tier is HTTP-only, which causes mixed-content errors in HTTPS contexts and violates the BFF posture. Always call from the backend.
- **Calling open-meteo with `forecast_days` > 2 for the hourly strip:** For a ~12h hourly strip starting from the current hour, `forecast_days=2` is sufficient. Requesting 7+ days wastes bandwidth and response size.
- **Using `window.open('spotify://')` or `window.location.href` for app schemes:** Just use a bare `<a href="spotify://...">` with no `target` attribute. The browser handles the OS protocol dispatch. `window.open` on a custom scheme creates a blank tab.
- **Using `z.string().url()` Zod validator for quickLinks:** This rejects `spotify://`, `discord://`, `obsidian://`. Relax to `z.string().min(1)` or a custom URI validator.
- **Hardcoded fallback city on geo-IP failure:** D-05 requires error state + Retry. Never silently substitute a city.
- **Re-instantiating WeatherProvider per request:** The TTL cache lives in the singleton instance. Use `export const weatherProvider = new WeatherProvider()` exactly once (A4 pattern from all other providers).

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Weather condition descriptions | Custom NWS/OpenWeatherMap scraper | open-meteo API (WMO codes) | No key, 10K/day free, returns standard WMO codes mapping to known descriptions |
| IP geolocation | Custom GeoIP database lookup | ip-api.com no-arg HTTP request | Zero setup, 45 req/min free, returns lat/lon/timezone as JSON |
| Favicon images | Download and serve from local disk | Google S2 favicon service (`<img>` tag) | Zero infrastructure; Google's CDN; graceful browser-level fallback |
| Tooltip for link labels | CSS `title` attribute or custom popup | shadcn `Tooltip` (already installed) | Already in `client/src/components/ui/tooltip.tsx`; design-system consistent |
| Custom URL scheme dispatch | `window.location.href` manipulation, navigator checks | Bare `<a href="...">` anchor | OS-level protocol handler dispatch; no JS gymnastics needed |
| WMO code lookup | Inline switch on every render | Module-level `WMO_CODES` constant map | One import, zero runtime cost |

---

## open-meteo API Reference (Verified)

**Endpoint:** `https://api.open-meteo.com/v1/forecast`
**[VERIFIED: open-meteo.com/en/docs]**

### Required parameters
| Param | Value | Notes |
|-------|-------|-------|
| `latitude` | `{float}` | Decimal degrees |
| `longitude` | `{float}` | Decimal degrees |
| `current` | `temperature_2m,weather_code` | Current conditions |
| `daily` | `temperature_2m_max,temperature_2m_min,weather_code` | Today's hi/lo |
| `hourly` | `temperature_2m,weather_code` | Hourly strip |
| `temperature_unit` | `fahrenheit` | D-02 — US user |
| `timezone` | `auto` | Resolves from lat/lon automatically |
| `forecast_days` | `2` | Today + tomorrow buffer sufficient for 12h strip |

### Response shape (simplified)
```json
{
  "latitude": 37.77,
  "longitude": -122.42,
  "timezone": "America/Los_Angeles",
  "current": {
    "time": "2026-06-17T10:00",
    "temperature_2m": 63.2,
    "weather_code": 1
  },
  "hourly": {
    "time": ["2026-06-17T00:00", "2026-06-17T01:00", ...],
    "temperature_2m": [55.1, 54.8, ...],
    "weather_code": [0, 1, ...]
  },
  "daily": {
    "time": ["2026-06-17", "2026-06-18"],
    "temperature_2m_max": [72.4, 68.1],
    "temperature_2m_min": [54.2, 52.8],
    "weather_code": [1, 3]
  }
}
```

**Hourly strip extraction:** Filter `hourly.time` for entries >= current hour (local time from `timezone` field), take the next 12. Match index with `hourly.temperature_2m[i]` and `hourly.weather_code[i]`. Use `current.time` from the response to determine "now" — it is already in the local timezone.

---

## WMO Weather Code → Lucide Icon + Label Mapping

**[VERIFIED: open-meteo.com/en/docs WMO table]**

Only the documented codes are used — gaps in the 0-99 range (e.g., 2-44) are not issued by open-meteo.

```typescript
// Source: canonical WMO code table from open-meteo docs
// Lucide icon names confirmed present in lucide-react (part of shadcn/ui)
export const WMO_CODES: Record<number, { label: string; icon: string }> = {
  0:  { label: 'Clear sky',           icon: 'Sun' },
  1:  { label: 'Mainly clear',        icon: 'Sun' },
  2:  { label: 'Partly cloudy',       icon: 'CloudSun' },
  3:  { label: 'Overcast',            icon: 'Cloud' },
  45: { label: 'Fog',                 icon: 'CloudFog' },
  48: { label: 'Rime fog',            icon: 'CloudFog' },
  51: { label: 'Light drizzle',       icon: 'CloudDrizzle' },
  53: { label: 'Drizzle',             icon: 'CloudDrizzle' },
  55: { label: 'Dense drizzle',       icon: 'CloudDrizzle' },
  56: { label: 'Freezing drizzle',    icon: 'CloudHail' },
  57: { label: 'Heavy freezing drizzle', icon: 'CloudHail' },
  61: { label: 'Light rain',          icon: 'CloudRain' },
  63: { label: 'Rain',                icon: 'CloudRain' },
  65: { label: 'Heavy rain',          icon: 'CloudRain' },
  66: { label: 'Freezing rain',       icon: 'CloudHail' },
  67: { label: 'Heavy freezing rain', icon: 'CloudHail' },
  71: { label: 'Light snow',          icon: 'CloudSnow' },
  73: { label: 'Snow',                icon: 'CloudSnow' },
  75: { label: 'Heavy snow',          icon: 'CloudSnow' },
  77: { label: 'Snow grains',         icon: 'CloudSnow' },
  80: { label: 'Light showers',       icon: 'CloudRain' },
  81: { label: 'Showers',             icon: 'CloudRain' },
  82: { label: 'Violent showers',     icon: 'CloudRain' },
  85: { label: 'Snow showers',        icon: 'CloudSnow' },
  86: { label: 'Heavy snow showers',  icon: 'CloudSnow' },
  95: { label: 'Thunderstorm',        icon: 'CloudLightning' },
  96: { label: 'Thunderstorm w/ hail', icon: 'CloudLightning' },
  99: { label: 'Thunderstorm w/ heavy hail', icon: 'CloudLightning' },
}

export function getCondition(code: number) {
  return WMO_CODES[code] ?? { label: 'Unknown', icon: 'Cloud' }
}
```

**Note on `CloudSun`:** Lucide includes `CloudSun` (a combined cloud-sun icon) which maps well to WMO code 2 (partly cloudy). Confirm it is exported by the installed version at implementation time; fallback to `Cloud` if absent.

**[ASSUMED]** — `CloudSun` name confirmed from Lucide docs search; executor must verify the exact export name at implementation time.

---

## ip-api.com Reference (Verified)

**Endpoint:** `http://ip-api.com/json` (no path, no params → auto-detects caller IP)
**[VERIFIED: ip-api.com/docs/api:json]**

| Field | Type | Example |
|-------|------|---------|
| `status` | `"success"` \| `"fail"` | `"success"` |
| `lat` | `float` | `37.4192` |
| `lon` | `float` | `-122.0574` |
| `timezone` | `string` (IANA) | `"America/Los_Angeles"` |
| `city` | `string` | `"Mountain View"` |

**Critical constraints:**
- HTTP-only on free tier (no HTTPS) — must be called from the Hono backend, never from the browser [VERIFIED: ip-api.com/docs/api:json]
- 45 requests/minute rate limit [VERIFIED: ip-api.com docs]
- A 10-min TTL cache in WeatherProvider means at most 6 calls/hour — far under the limit

**Selective fields param:** Use `?fields=status,lat,lon,timezone` to minimize response size (avoids the ~20 extra fields in the default response). This is a documented optimization on ip-api.com.

---

## App-Scheme URI Verification (D-11)

Research findings for the exact "just launch this app" URIs. All confirmed via official docs or authoritative community sources where noted.

| App | URI | Source | Confidence |
|-----|-----|--------|------------|
| Spotify | `spotify://` | Community docs (Spotify Community forum); bare scheme opens the app | [ASSUMED] |
| Steam | `steam://open/main` | Valve Developer Community wiki (Steam Browser Protocol) — "opens your favorite window" | [CITED: steamcommunity.com/discussions/forum/1/540744935066349428/] |
| Discord | `discord://` | macOS URL Schemes repo (GitHub SKaplanOfficial) — "Opens Discord.app" | [CITED: github.com/SKaplanOfficial/macOS-URL-Schemes-for-macOS-Applications] |
| Obsidian | `obsidian://` | Official Obsidian docs — "To open Obsidian on your device, you can type or click obsidian://" | [CITED: obsidian.md/help/Extending+Obsidian/Obsidian+URI] |

**Implementation note on Spotify:** `spotify://` is the bare launch URI. If the app is not running, macOS will launch it and open its main window. The specific `spotify:track:X` and `spotify:artist:X` deep-link variants open content — not needed here. Mark as [ASSUMED] for the planner because the official Spotify developer docs focus on iOS deep-links and do not have a macOS-specific "just launch" URI page.

**Fallback for app URIs that fail to launch:** An `<a href="discord://">` click that finds no registered handler does nothing visibly (the browser shows a brief "protocol handler not found" dialog on some systems, or silently fails). This is acceptable for a personal tool — the user chose to configure the link.

---

## Zod Validator Relaxation (D-10)

Current validator in `server/config/schemas.ts`:
```typescript
url: z.string().url()  // rejects spotify://, discord://, obsidian://
```

Required change:
```typescript
url: z.string().min(1)  // accept any non-empty string as a URI
```

**Why not a custom regex?** A custom regex that accepts `scheme://` is more complex and brittle (URI schemes are extensive). For a local single-user tool, `min(1)` is the correct trade-off: malformed URLs simply won't open anything, but the config won't reject them. If stricter validation is desired, the planner can add a regex like `/^[a-z][a-z0-9+\-.]*:/i` (standard URI scheme definition).

**[VERIFIED: server/config/schemas.ts — direct codebase read confirms the current `z.string().url()` validator]**

---

## Favicon Approach (D-07, Claude's Discretion)

**Recommendation: Google S2 favicon service as `<img>` tag with monogram fallback.**

```tsx
// For http(s) links only — app scheme links get monogram/config icon
const faviconUrl = `https://www.google.com/s2/favicons?domain=${new URL(link.url).hostname}&sz=32`

<img
  src={faviconUrl}
  alt=""
  aria-hidden="true"
  width={20}
  height={20}
  onError={(e) => {
    // Google returns a placeholder (not a 404) on miss — this fires only on network failure
    // Use CSS to hide the broken img and show the monogram sibling
    e.currentTarget.style.display = 'none'
    // Show monogram fallback via sibling visibility toggle
  }}
/>
```

**Fallback strategy:** Google S2 returns a placeholder image (not a 404) when it cannot find a favicon. The `onError` handler fires on network errors only. To catch the placeholder, compare `img.naturalWidth === 16 && img.naturalHeight === 16` (Google returns 16x16 gray globe as placeholder) — if so, swap to monogram. In practice for the seeded 8 web links (Gmail, YouTube, GitHub, Cloudflare), favicons are reliably served.

**Monogram generation:**
```tsx
function Monogram({ label }: { label: string }) {
  const letter = label.trim()[0]?.toUpperCase() ?? '?'
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '20px',
        height: '20px',
        borderRadius: 'var(--radius-sm)',
        background: 'var(--muted)',
        color: 'var(--muted-foreground)',
        fontSize: 'var(--text-label)',
        fontWeight: 600,
        lineHeight: 1,
      }}
    >
      {letter}
    </span>
  )
}
```

**[CITED: dev.to/simplr_sh/google-api-to-fetch-favicons-for-any-domain — Google S2 `www.google.com/s2/favicons?domain=...&sz=...` URL format]**

---

## Config Exposure to Client (Q9 from brief)

**Current state:** There is no `GET /api/config` route in `server/app.ts` (verified by direct codebase read — routes: load, status, uptime, agents, notes, auth, email, email-modify, email-pin, labels, calendar). The config is read only on the server side by each provider.

**Recommended approach:** Add a minimal `GET /api/config` route that returns only the non-secret public fields: `quickLinks` and `location`. The `SecretsConfig` (API keys, tokens) must never be exposed.

This is the cleanest approach over passing quickLinks through a weather route or any provider — Quick Links is purely config-driven and needs config directly.

**[VERIFIED: server/app.ts — direct codebase read confirms no config route exists]**

---

## Existing Patterns to Mirror (Q8 from brief)

All confirmed by direct codebase reads in this session.

| New file | Mirror | Location |
|----------|--------|----------|
| `server/providers/weather.ts` | `CalendarProvider` (getOrFetch TTL cache, singleton export, fetch() throws on error) | `server/providers/calendar.ts` |
| `server/routes/weather.ts` | `calendarRoute` (PanelResponse envelope, try/catch error string) | `server/routes/calendar.ts` |
| `server/routes/config.ts` | `notesRoute` (simple `loadX()` + `c.json(response)`) | `server/routes/notes.ts` |
| `client/src/lib/api.ts` — `useWeather` | `useCalendar` (refetchInterval: 600_000, staleTime: 590_000) | `client/src/lib/api.ts` |
| `client/src/lib/api.ts` — `useConfig` | `useLabels` (staleTime: Infinity, refetchOnWindowFocus: false) | `client/src/lib/api.ts` |
| `WeatherPanel.tsx` | `CalendarPanel.tsx` (own PanelShell, 7-state machine, no OAuth) | `client/src/components/panels/CalendarPanel.tsx` |
| `QuickLinksPanel.tsx` | `AgentsPanel.tsx` (own PanelShell, configured/empty/populated states) | `client/src/components/panels/AgentsPanel.tsx` |
| `DashboardGrid.tsx` additions | existing if-chain for uptime/agents/notes/email/calendar | `client/src/components/layout/DashboardGrid.tsx` |

---

## Common Pitfalls

### Pitfall 1: ip-api.com called from browser (HTTP-only violation)
**What goes wrong:** Browser blocks `http://ip-api.com/json` due to mixed-content policy (dashboard served via Vite at localhost but production browsers block HTTP from HTTPS origins).
**Why it happens:** Forgetting that ip-api.com is HTTP-only on the free tier.
**How to avoid:** ip-api.com must only be called from `server/providers/weather.ts`. The BFF enforces this.
**Warning signs:** CORS error or mixed-content error in browser console.

### Pitfall 2: open-meteo hourly data includes past hours
**What goes wrong:** The hourly array starts at midnight of the forecast day, so at 10 AM there are 10 already-past entries before the "next 12" strip.
**Why it happens:** open-meteo returns all 24 (or 48) hourly slots for the day(s) requested.
**How to avoid:** Filter `hourly.time` entries where the hour >= `current.time` before slicing 12. The `current.time` field is in local time (matches `timezone` in the response).
**Warning signs:** Weather panel shows hours from midnight instead of the current hour.

### Pitfall 3: `z.string().url()` silently dropping app-scheme links from config
**What goes wrong:** A user adds `spotify://` to `config.json`; `AppConfigSchema.parse()` throws a Zod validation error for the whole `quickLinks` array (or the entire parse fails).
**Why it happens:** `z.string().url()` follows RFC 3986 and rejects non-http(s) schemes.
**How to avoid:** Relax to `z.string().min(1)` before implementing Quick Links (D-10).
**Warning signs:** Quick Links panel shows empty even though config.json has entries.

### Pitfall 4: Google S2 favicon service returns 16x16 gray globe, not a 404
**What goes wrong:** `<img onError>` never fires for unknown domains; the panel renders a generic Google globe icon.
**Why it happens:** Google returns a placeholder rather than a 404 HTTP error.
**How to avoid:** Either accept the Google fallback as "good enough" for the seeded links (Gmail/YouTube/GitHub/Cloudflare all have real favicons), or detect the 16x16 placeholder via `img.naturalWidth === 16` in `onLoad` and substitute the monogram.
**Warning signs:** Some tiles show a small gray circle instead of the monogram.

### Pitfall 5: New radix packages not added to vitest `dedupe` list
**What goes wrong:** `Invalid hook call` or duplicate React instance error in tests if a new Radix package is installed for Quick Links tooltips.
**Why it happens:** vitest.config.ts has a manual `dedupe` list for `@radix-ui/react-tooltip` — already present. No new Radix packages needed for Phase 5 (Tooltip already installed).
**Warning signs:** `Invalid hook call` during vitest runs after adding any Radix dependency.

### Pitfall 6: `window.open('spotify://', '_blank')` forces a blank tab
**What goes wrong:** A new blank tab opens briefly, then the OS dispatches the protocol. The blank tab stays open.
**Why it happens:** `target="_blank"` or `window.open` with `_blank` always opens a tab before handing off to the OS.
**How to avoid:** Use `<a href="spotify://...">` with no `target` attribute. The browser dispatches the protocol handler without opening a tab.
**Warning signs:** User sees a flash of an empty tab when clicking Spotify/Discord/etc.

---

## Code Examples

### open-meteo fetch with full param set
```typescript
// Source: open-meteo.com/en/docs [VERIFIED]
const url = new URL('https://api.open-meteo.com/v1/forecast')
url.searchParams.set('latitude', '37.77')
url.searchParams.set('longitude', '-122.42')
url.searchParams.set('current', 'temperature_2m,weather_code')
url.searchParams.set('daily', 'temperature_2m_max,temperature_2m_min,weather_code')
url.searchParams.set('hourly', 'temperature_2m,weather_code')
url.searchParams.set('temperature_unit', 'fahrenheit')
url.searchParams.set('timezone', 'auto')
url.searchParams.set('forecast_days', '2')
// Result: https://api.open-meteo.com/v1/forecast?latitude=37.77&longitude=-122.42&...
```

### ip-api.com selective fields request
```typescript
// Source: ip-api.com/docs/api:json [VERIFIED]
// Called from server ONLY — HTTP-only free tier
const res = await fetch('http://ip-api.com/json?fields=status,lat,lon,timezone')
const geo = await res.json()
// { status: 'success', lat: 37.4192, lon: -122.0574, timezone: 'America/Los_Angeles' }
```

### Hourly strip extraction from open-meteo response
```typescript
// [ASSUMED] — logic follows directly from the response shape
function extractHourlyStrip(wx: OpenMeteoResponse, count = 12) {
  const currentTime = wx.current.time  // e.g. "2026-06-17T10:00"
  const startIndex = wx.hourly.time.findIndex((t) => t >= currentTime)
  if (startIndex === -1) return []
  return wx.hourly.time.slice(startIndex, startIndex + count).map((time, i) => ({
    time,
    temp: wx.hourly.temperature_2m[startIndex + i],
    code: wx.hourly.weather_code[startIndex + i],
  }))
}
```

### Quick Links anchor with scheme dispatch
```typescript
// Source: D-09 from 05-CONTEXT.md [VERIFIED intent; pattern is standard HTML]
const isWeb = (url: string) => /^https?:\/\//i.test(url)

// In JSX:
<a
  href={link.url}
  {...(isWeb(link.url)
    ? { target: '_blank', rel: 'noopener noreferrer' }
    : { /* no target — macOS protocol handler */ }
  )}
  style={{ display: 'block', textDecoration: 'none' }}
>
  {/* tile content */}
</a>
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `keytar` for keychain access | `keyring-node` (NAPI successor) | keytar archived ~2023 | No API change; keytar deprecated |
| Tailwind `tailwind.config.js` | `@tailwindcss/vite` plugin (no config file) | Tailwind v4, 2024 | Already adopted in Phase 1 |
| `z.string().url()` for all link validators | `z.string().min(1)` for mixed-scheme links | Phase 5 (this phase) | Required for app-scheme URIs |

**Deprecated/outdated:**
- `z.string().url()` for quickLinks: valid for web-only links; must be relaxed this phase per D-10.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `spotify://` (bare, no path) launches the Spotify app on macOS | App-Scheme URI Verification | Spotify might require `spotify://open` or similar path; executor verifies before shipping config.json seed |
| A2 | `CloudSun` is exported from the installed version of lucide-react | WMO Code Mapping | Executor substitutes `Cloud` or `SunCloud` if absent — zero functional impact |
| A3 | Google S2 favicon returns a placeholder (not 404) for unknown domains | Favicon Approach | If it returns 404, `onError` fires and monogram shows — better outcome, not worse |
| A4 | `GET /api/config` shape `{ quickLinks, location }` is sufficient for all client consumers | Config Exposure | If other panels need config in the future, the route can be extended with no breaking change |

---

## Open Questions (RESOLVED)

Both items below are low-risk, executor-time verifications with safe fallbacks already baked into the plan actions — neither blocks planning or execution.

1. **Lucide `CloudSun` export name** — **RESOLVED** (handled by Plan 05-01 Task 3).
   - What we know: WMO code 2 (partly cloudy) best maps to a combined cloud-sun icon.
   - What's unclear: Whether the installed lucide-react version exports `CloudSun` or `CloudSunRain` or something else.
   - Resolution: Plan 05-01 Task 3 action instructs the executor to verify the export via the lucide-react import and use `Cloud` as the WMO code-2 fallback if `CloudSun` is absent (`grep -r "CloudSun" client/node_modules/lucide-react/dist/`). Safe fallback path is in the plan — no architectural unknown remains.

2. **Spotify bare-scheme launch reliability** — **RESOLVED** (verified at UAT by Plan 05-03 Task 2; documented in D-11 / PATTERNS app_scheme_reference).
   - What we know: Community sources say `spotify://` opens the app. Official Spotify dev docs target iOS.
   - What's unclear: Whether macOS Spotify registers `spotify://` or requires a subpath.
   - Resolution: Plan 05-03 Task 2 (human-verify UAT) tests `spotify://` in the browser before shipping. If it opens a blank tab, the seed is updated to `spotify:` (no slashes — the native Spotify URI format). The intent (launch Spotify) and base scheme are locked per D-11; the exact URI is confirmed at implementation.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Hono backend | Yes | v25.8.1 | — |
| npm | Package installs | Yes | 11.11.0 | — |
| open-meteo API | WeatherProvider | Yes (public, no key) | N/A | — |
| ip-api.com API | WeatherProvider (geo-IP) | Yes (public, no key) | N/A | config lat/lng override |
| Google S2 favicon | QuickLinksPanel (favicons) | Yes (public) | N/A | monogram fallback |

**Missing dependencies with no fallback:** None.
**Missing dependencies with fallback:** ip-api.com is the only external dependency for the MVP path, and `config.location.lat/lng` is the explicit override path (D-04).

---

## Validation Architecture

> `workflow.nyquist_validation` is `true` in `.planning/config.json` — section required.

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 3.x + @testing-library/react |
| Config file | `vitest.config.ts` (project root) |
| Quick run command | `npx vitest run client/src/components/panels/WeatherPanel.test.tsx client/src/components/panels/QuickLinksPanel.test.tsx` |
| Full suite command | `npx vitest run` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| WX-01 | WeatherPanel renders current temp + condition for auto-detected location | unit (vi.mock useWeather) | `npx vitest run client/src/components/panels/WeatherPanel.test.tsx` | No — Wave 0 |
| WX-01 | WeatherPanel renders error state + Retry on fetch failure (D-05) | unit | same file | No — Wave 0 |
| WX-01 | WeatherPanel renders loading skeleton on initial fetch | unit | same file | No — Wave 0 |
| WX-02 | WeatherPanel renders today's high and low | unit (vi.mock useWeather) | same file | No — Wave 0 |
| WX-01+02 | `WeatherProvider.fetch()` calls ip-api then open-meteo, returns WeatherData | unit (vi.spyOn fetch) | `npx vitest run server/providers/weather.test.ts` | No — Wave 0 |
| WX-01+02 | WeatherProvider uses config lat/lng override when set (D-04) | unit | same file | No — Wave 0 |
| WX-01+02 | WeatherProvider.getOrFetch() returns cached data within TTL | unit | same file | No — Wave 0 |
| QL-01 | QuickLinksPanel renders icon tiles for each link in config | unit (vi.mock useConfig) | `npx vitest run client/src/components/panels/QuickLinksPanel.test.tsx` | No — Wave 0 |
| QL-01 | QuickLinksPanel renders helpful empty state when quickLinks is empty (D-13) | unit | same file | No — Wave 0 |
| QL-01 | http(s) links render with `target="_blank"` | unit | same file | No — Wave 0 |
| QL-01 | App-scheme links render without `target` attribute | unit | same file | No — Wave 0 |
| QL-01 | `GET /api/config` route returns quickLinks array | unit (route.fetch) | `npx vitest run server/routes/config.test.ts` | No — Wave 0 |
| D-10 | Zod schema accepts `spotify://` as valid quickLink url | unit | `npx vitest run server/config/schemas.test.ts` (extend existing) | Partial — schemas.ts has no test file |

### Sampling Rate
- **Per task commit:** `npx vitest run client/src/components/panels/WeatherPanel.test.tsx client/src/components/panels/QuickLinksPanel.test.tsx server/providers/weather.test.ts server/routes/config.test.ts`
- **Per wave merge:** `npx vitest run`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `client/src/components/panels/WeatherPanel.test.tsx` — covers WX-01, WX-02
- [ ] `client/src/components/panels/QuickLinksPanel.test.tsx` — covers QL-01
- [ ] `server/providers/weather.test.ts` — covers WeatherProvider fetch, cache, location override
- [ ] `server/routes/config.test.ts` — covers GET /api/config
- [ ] `server/routes/weather.test.ts` — covers GET /api/weather route

Existing test infrastructure (vitest, @testing-library/react, jsdom/node environmentMatchGlobs, vi.mock pattern) is fully in place — all Wave 0 gaps are new test files, no framework setup needed.

---

## Security Domain

> `security_enforcement` not explicitly disabled — section required.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No | Weather/Quick Links have no auth |
| V3 Session Management | No | No session data |
| V4 Access Control | No | Local-only; single-user |
| V5 Input Validation | Yes | `z.string().min(1)` for quickLinks url — prevents Zod parse crash; `loadConfig()` uses `.parse()` which throws on schema violations |
| V6 Cryptography | No | No new secrets |

### Known Threat Patterns for This Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Malformed config.json (user edits) causes server crash | Tampering | `readJsonFile()` already has try/catch for JSON.parse; Zod `.parse()` throws on schema violation — caught by route error handler |
| XSS via favicon URL (if constructed from config url) | Tampering | `new URL(link.url).hostname` isolates the hostname; never use `link.url` directly in an `<img src>` (only pass `hostname` to the favicon service URL) |
| Open redirect via app-scheme links | Elevation | No server-side redirect; `<a href>` anchor dispatches to OS protocol handler — browser controls the execution |
| ip-api.com response injection (SSRF-like) | Tampering | Parse only `lat`, `lon`, `timezone` fields from the geo-IP response; validate `status === 'success'`; never use response values as filesystem paths |

---

## Sources

### Primary (HIGH confidence)
- `open-meteo.com/en/docs` — API endpoint, query params (`current`, `daily`, `hourly`, `temperature_unit`, `timezone`, `forecast_days`), WMO weather code table, response shape [VERIFIED via WebFetch]
- `ip-api.com/docs/api:json` — `lat`, `lon`, `timezone` field names, `status` field, HTTP-only free tier, 45 req/min rate limit [VERIFIED via WebFetch]
- `server/providers/calendar.ts` — CalendarProvider pattern for WeatherProvider [VERIFIED: direct codebase read]
- `server/routes/calendar.ts` — calendarRoute pattern for weatherRoute [VERIFIED: direct codebase read]
- `server/app.ts` — no existing config route (confirms need for new route) [VERIFIED: direct codebase read]
- `server/config/schemas.ts` — current `z.string().url()` validator for quickLinks [VERIFIED: direct codebase read]
- `client/src/lib/api.ts` — useCalendar, useLabels hook patterns for useWeather, useConfig [VERIFIED: direct codebase read]
- `client/src/components/layout/DashboardGrid.tsx` — fallthrough pattern for weather/quicklinks [VERIFIED: direct codebase read]
- `client/src/components/panels/PanelShell.tsx` — panel anatomy, CSS token usage, headerBadge slot [VERIFIED: direct codebase read]
- `client/src/components/panels/panel-registry.ts` — weather (stagger 2, Cloud icon) and quicklinks (stagger 6, Link icon) already registered [VERIFIED: direct codebase read]
- `client/src/components/ui/tooltip.tsx` — Tooltip already installed (shadcn, Radix) [VERIFIED: direct codebase read]
- `vitest.config.ts` — test framework, dedupe list, environmentMatchGlobs [VERIFIED: direct codebase read]

### Secondary (MEDIUM confidence)
- `obsidian.md/help/Extending+Obsidian/Obsidian+URI` — `obsidian://` opens app [CITED: official Obsidian docs]
- Steam Browser Protocol discussions — `steam://open/main` opens the app main window [CITED: steamcommunity.com discussions]
- GitHub SKaplanOfficial/macOS-URL-Schemes — `discord://` opens Discord.app [CITED: GitHub community resource]
- `dev.to/simplr_sh/google-api-to-fetch-favicons-for-any-domain` — Google S2 favicon URL format [CITED]

### Tertiary (LOW confidence / ASSUMED)
- `spotify://` bare scheme launches Spotify on macOS — community sources only; no official macOS docs [ASSUMED: A1]
- `CloudSun` Lucide icon name — training knowledge; executor verifies at implementation [ASSUMED: A2]

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new packages; all dependencies verified in codebase
- API surface (open-meteo, ip-api.com): HIGH — verified via official docs
- Architecture patterns: HIGH — confirmed by direct reads of calendar/notes/agents analogs
- App-scheme URIs: MEDIUM — Steam/Discord/Obsidian cited from official/authoritative community sources; Spotify ASSUMED
- Pitfalls: HIGH — all confirmed from either codebase patterns or verified API behavior

**Research date:** 2026-06-17
**Valid until:** 2026-07-17 (stable APIs; open-meteo and ip-api.com have been stable for years; app scheme URIs rarely change)
