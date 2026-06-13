# Phase 1: Foundation & Design System - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-12
**Phase:** 1-Foundation & Design System
**Areas discussed:** Design personality, Layout & emphasis, Motion language, Secrets & storage, Primary theme

---

## Design Personality

### Mood
| Option | Description | Selected |
|--------|-------------|----------|
| Calm & minimal | Neutral grays, generous whitespace, restrained (recommended) | |
| Warm & cozy | Soft warm neutrals, friendly rounded feel | |
| Technical & data-dense | Cooler tones, sharper contrast, mission-control feel | ✓ |
| Bold & vivid | Strong saturated accent, high contrast | |

### Accent color
| Option | Description | Selected |
|--------|-------------|----------|
| Cool blue / indigo | Trustworthy, easy on the eyes, pairs with green/red status (recommended) | ✓ |
| Warm amber / orange | Energetic; competes with amber 'paused' status | |
| Muted / near-neutral | Let status colors be the only saturation | |
| Violet / purple | Modern, premium, distinct from status colors | |

### Density
| Option | Description | Selected |
|--------|-------------|----------|
| Airy & spacious | Big padding, fewer items, breathing room (recommended) | |
| Balanced | Moderate padding | |
| Compact & dense | Tighter spacing, more data per panel | ✓ |

**User's choice:** Technical & data-dense mood + cool blue/indigo accent + compact & dense panels.
**Notes:** Coherent "mission control" direction, chosen deliberately over the recommended calm/minimal/airy defaults.

---

## Layout & Emphasis

### Uptime emphasis
| Option | Description | Selected |
|--------|-------------|----------|
| Uptime hero | Uptime gets a larger/top-anchored slot (recommended) | |
| Bento grid, varied sizes | No single hero; panels sized by content | ✓ |
| Uniform equal cards | Every panel the same size | |

### Viewport
| Option | Description | Selected |
|--------|-------------|----------|
| Fit one screen (no scroll) | All 7 panels sized to viewport (recommended) | ✓ |
| Allow vertical scroll | Panels keep natural height; scroll for overflow | |
| Hybrid — priority above fold | Uptime + urgent guaranteed above fold | |

### Grid width
| Option | Description | Selected |
|--------|-------------|----------|
| 3 columns | Balanced for 7 panels on laptop/desktop (recommended) | ✓ |
| 4 columns | Wider, more mission-control | |
| 2 columns | Larger panels, taller overall | |
| You decide | Let planning pick | |

**User's choice:** Bento grid (varied sizes) + fit one screen (no scroll) + 3 columns.
**Notes:** Uptime stays prominent by being always-present and reliable rather than by being oversized.

---

## Motion Language

### Intensity
| Option | Description | Selected |
|--------|-------------|----------|
| Subtle & quick | Fast fades, gentle stagger ~150-250ms (recommended) | ✓ |
| Moderate & smooth | Noticeable easing, longer durations | |
| Expressive & springy | Spring physics, pronounced stagger | |

### Replay
| Option | Description | Selected |
|--------|-------------|----------|
| Animate every open | Fresh staggered entrance each load (recommended) | ✓ |
| First load only | Animate once per session | |
| You decide | Let motion doc pick | |

### Loading
| Option | Description | Selected |
|--------|-------------|----------|
| Shimmer skeletons | Panel-shaped placeholders, no layout shift (recommended) | ✓ |
| Simple pulse / fade | Gentler placeholder | |
| Minimal spinner | Small centered indicator, causes layout pop | |

**User's choice:** Subtle & quick + replays every open + shimmer skeletons.
**Notes:** Daily entrance is intentional "good morning" emotional design; in-panel refreshes must not re-trigger it.

---

## Secrets & Storage

### Secrets storage
| Option | Description | Selected |
|--------|-------------|----------|
| Plain secrets.json file | ~/.config/dailydash/secrets.json, roadmap-aligned (recommended) | ✓ |
| macOS Keychain (keyring-node) | Encrypted, OS-controlled; native dep, macOS-only — CLAUDE.md pick | |
| Hybrid: Keychain + file fallback | Prefer Keychain, file fallback on first run | |

### Persistence
| Option | Description | Selected |
|--------|-------------|----------|
| JSON now, SQLite when needed | state.json Phase 1; SQLite in Phase 2 (recommended) | ✓ |
| SQLite + Drizzle from day one | Set up DB now per CLAUDE.md | |
| JSON files only (defer DB) | Keep file-based, revisit later | |

### Config structure
| Option | Description | Selected |
|--------|-------------|----------|
| Split: config.json + secrets.json | Non-secret prefs vs keys/tokens separated (recommended) | ✓ |
| Single combined config.json | Everything incl. keys in one file | |
| You decide | Let planning pick | |

**User's choice:** Plain secrets.json + JSON-now-SQLite-later + split config/secrets files.
**Notes:** Resolves a direct conflict between the ROADMAP (file-based) and CLAUDE.md's stack table (Keychain + SQLite). Roadmap/file-based wins for Phase 1; SQLite deferred to Phase 2's uptime event history.

---

## Primary Theme

| Option | Description | Selected |
|--------|-------------|----------|
| Dark-first | Tokens tuned for dark as canonical; light derived (recommended for the aesthetic) | ✓ |
| Light-first | Author for light as canonical; dark derived | |
| Equal / neutral-driven | Both from one semantic token set, neither favored | |

**User's choice:** Dark-first.
**Notes:** Matches the technical/mission-control direction; light mode fully supported and switches live off OS preference.

---

## Claude's Discretion

- Provider contract interface shape (left to planner/researcher so all panels plug in uniformly).
- Exact responsive breakpoints / how 3 columns collapse on narrow widths.
- Single start command implementation (`concurrently` per CLAUDE.md).
- Specific design token values (authored dark-first; deeper specifics via `/gsd:ui-phase 1`).
- Placeholder panel content — confirmed default: titled header + representative shimmer skeleton per slot.

## Deferred Ideas

- SQLite + Drizzle persistence — deferred to Phase 2 (uptime event history). No SQLite scaffolding in Phase 1.
- No scope-creep ideas surfaced; discussion stayed within phase boundary.
