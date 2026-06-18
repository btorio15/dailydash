---
phase: 05-weather-quick-links-polish
plan: 01
subsystem: weather-panel
tags: [weather, open-meteo, ip-api, panel, BFF, TDD]
dependency_graph:
  requires: [04-google-oauth-email-calendar]
  provides: [weather-panel, useWeather-hook, WeatherProvider, weather-route]
  affects: [DashboardGrid, api.ts, server/app.ts]
tech_stack:
  added: []
  patterns:
    - WeatherProvider mirrors CalendarProvider (PanelProvider<T>, getOrFetch TTL cache, singleton)
    - weatherRoute mirrors calendarRoute (PanelResponse envelope, try/catch, HTTP 200 errors)
    - useWeather mirrors useCalendar (refetchInterval 600_000, staleTime 590_000)
    - WMO_CODES module-level map + getCondition fallback (client-side presentational transform)
    - CSS-variable tokens only throughout WeatherPanel (D-14 enforced)
key_files:
  created:
    - server/providers/weather.ts
    - server/providers/weather.test.ts
    - server/routes/weather.ts
    - server/routes/weather.test.ts
    - client/src/components/panels/WeatherPanel.tsx
    - client/src/components/panels/WeatherPanel.test.tsx
  modified:
    - server/app.ts
    - client/src/lib/api.ts
    - client/src/components/layout/DashboardGrid.tsx
decisions:
  - WeatherProvider ip-api.com call uses HTTP (backend-only, free tier constraint, T-05-01)
  - hourly strip extraction via findIndex(t >= current.time) then slice 12 (Pitfall 2 fix)
  - WMO_CODES module-level constant map — no runtime switch, zero cost lookups
  - CloudSun confirmed present in installed lucide-react — used for WMO code 2
  - useWeather mock in tests uses getAllByText for temps that appear in both current and hourly
metrics:
  duration: "~25 minutes"
  completed: "2026-06-18"
  tasks: 3
  files: 9
---

# Phase 5 Plan 1: Weather Panel — End-to-End Vertical Slice Summary

**One-liner:** ip-api geo-IP → open-meteo BFF fetch with 10-min TTL cache, GET /api/weather route, useWeather hook, and WeatherPanel rendering current temp (°F) + WMO condition icon + today hi/lo + 12h hourly strip.

## What Was Built

A complete end-to-end weather panel slice:

1. **`server/providers/weather.ts`** — `WeatherProvider` singleton implementing `PanelProvider<WeatherData>`:
   - Location precedence (D-04): uses `config.location.lat/lng` when set, else calls ip-api.com for geo-IP (HTTP-only, backend-only per T-05-01)
   - ip-api.com parsing: only `status`, `lat`, `lon`, `timezone` fields read (T-05-04 SSRF guard)
   - open-meteo URL built via `new URL()` + searchParams (no string concatenation)
   - hourly strip extraction: `findIndex(t >= current.time)` then `slice(12)` to skip past hours (Pitfall 2)
   - 10-min TTL cache via `getOrFetch(600_000)`; singleton exported per A4 pattern
   - Throws `'Geo-IP lookup failed'` on ip-api failure (no hardcoded city fallback, D-05)

2. **`server/routes/weather.ts`** — `weatherRoute` mirrors calendarRoute exactly:
   - `GET /api/weather` returns `PanelResponse<WeatherData>` envelope
   - Provider errors land in `response.error`, HTTP status always 200
   - No secrets in response body (T-05-02)

3. **`server/app.ts`** — `weatherRoute` registered at `/api` after `calendarRoute`

4. **`client/src/lib/api.ts`** — `useWeather` + `WeatherPanelResponse` + `WeatherDataClient` added adjacent to `useCalendar`

5. **`client/src/components/panels/WeatherPanel.tsx`** (190 lines):
   - `WMO_CODES` module-level map (25 codes, 0-99) + `getCondition()` with Cloud fallback
   - `CloudSun` confirmed present in installed lucide-react
   - Renders: big current temp, condition icon + label, hi/lo line, horizontal hourly strip in ScrollArea
   - ErrorBlock: "Could not load WEATHER" + "Retry Connection" button (no city fallback)
   - Loading state: `<WeatherSkeleton />` (already existed in PanelSkeletons.tsx)
   - CSS-variable tokens only — zero hex literals confirmed

6. **`client/src/components/layout/DashboardGrid.tsx`** — added `panel.id === 'weather'` branch dispatching to `<WeatherPanel />`

## Tests

- `server/providers/weather.test.ts`: 6 tests covering ip-api → open-meteo flow, config override, TTL cache, geo-IP failure, hourly strip filtering
- `server/routes/weather.test.ts`: 3 tests covering PanelResponse envelope success/failure, T-05-02 leakage guard
- `client/src/components/panels/WeatherPanel.test.tsx`: 8 tests covering loading skeleton, populated (temp/label/hi-lo/hourly), error state, Retry click

**Total: 17 new tests + 249 existing = 266 tests, all green.**

## Commits

| Hash | Message |
|------|---------|
| fb84ab1 | feat(05-01): WeatherProvider — ip-api geo-IP → open-meteo BFF, 10-min TTL cache, location override |
| 95b4770 | feat(05-01): GET /api/weather route + app.ts registration |
| 1608f3b | feat(05-01): useWeather hook + WeatherPanel component + DashboardGrid dispatch |

## Deviations from Plan

None — plan executed exactly as written.

The `vi.mock` + `vi.resetModules()` pattern for the provider tests required a `beforeEach` reset of the `loadConfig` mock return value to prevent test-order contamination. This is a test-hygiene fix inline with the test structure, not a deviation.

## Known Stubs

None. WeatherPanel renders live data from `useWeather()` with no hardcoded placeholders.

## Threat Flags

No new threat surface introduced beyond what was documented in the plan's threat model. ip-api.com is backend-only (T-05-01 enforced), response has no secrets (T-05-02 tested), SSRF guard on ip-api response (T-05-04 enforced).

## Self-Check: PASSED

Files created:
- server/providers/weather.ts ✓
- server/providers/weather.test.ts ✓
- server/routes/weather.ts ✓
- server/routes/weather.test.ts ✓
- client/src/components/panels/WeatherPanel.tsx ✓
- client/src/components/panels/WeatherPanel.test.tsx ✓

Commits confirmed:
- fb84ab1 ✓
- 95b4770 ✓
- 1608f3b ✓

Test suite: 266/266 passing ✓
