# Phase 5: Weather, Quick Links + Polish - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-17
**Phase:** 5-weather-quick-links-polish
**Areas discussed:** Weather content & units, Location source & fallback, Quick Links layout & icons, Quick Links defaults & empty state

---

## Weather content

| Option | Description | Selected |
|--------|-------------|----------|
| Minimal | Current temp + condition + today high/low | |
| + Hourly strip | Minimal plus next ~12h strip | ✓ |
| + Multi-day outlook | Minimal plus next ~5 days | |

**User's choice:** + Hourly strip
**Notes:** Adds a compact next-~12-hour strip on top of the WX-01 minimum.

## Units

| Option | Description | Selected |
|--------|-------------|----------|
| Fahrenheit | °F (US-based) | ✓ |
| Celsius | °C | |
| Make it configurable | Read from config, default °F | |

**User's choice:** Fahrenheit

## Location

| Option | Description | Selected |
|--------|-------------|----------|
| IP auto, config overrides | ip-api.com by default; config.location.lat/lng wins if set | ✓ |
| IP auto-detect only | Always geo-locate by IP | |
| Config coordinates only | Require lat/lng in config | |

**User's choice:** IP auto, config overrides

## WX fallback

| Option | Description | Selected |
|--------|-------------|----------|
| Error + retry | Standard panel error state with Retry | ✓ |
| Fall back to a default city | Hardcoded default location | |
| Prompt to set location | Hint to add config coords | |

**User's choice:** Error + retry

## QL layout

| Option | Description | Selected |
|--------|-------------|----------|
| Icon tiles + label | Tiles with label underneath | |
| Icon-only tiles | Icon-only, label on hover | ✓ |
| Label + icon rows | Vertical list | |

**User's choice:** Icon-only tiles (label on hover)

## QL icons

| Option | Description | Selected |
|--------|-------------|----------|
| Favicon, letter fallback | Auto favicon; monogram fallback; config Lucide icon wins | ✓ |
| Lucide name, letter fallback | Config icon name; monogram fallback | |
| First-letter monogram only | Always a letter tile | |

**User's choice:** Favicon, letter fallback

## QL defaults

| Option | Description | Selected |
|--------|-------------|----------|
| Start empty | User populates config.json | |
| Seed a few starters | Pre-populate common links | ✓ (user-provided set) |

**User's choice:** Seed with a user-provided set of 8 links. User also asked whether quick links can open native apps (e.g. Spotify) — answer: yes, via custom URL schemes; captured as D-09/D-10/D-11 (in-scope per QL-01 "links/tools").

## QL empty

| Option | Description | Selected |
|--------|-------------|----------|
| Helpful hint | Explain how to add links (config path + shape) | ✓ |
| Quiet message | Simple "no links yet" | |

**User's choice:** Helpful hint

---

## Claude's Discretion

- open-meteo query params + WMO-code → icon/label mapping.
- Hourly-strip length/format and small-panel layout.
- Favicon fetch approach + monogram styling.
- Polling cadence (weather ~10-min; quick links static/config-driven).
- Optional brand-favicon for app tiles instead of monogram.

## Deferred Ideas

- Brand-favicon-for-app-tiles polish.
- In-app link editing / drag-reorder, multi-location / alert weather, link usage analytics — out of scope, future phases.
