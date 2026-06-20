# Phase 6: Today's Destination Panel - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-20
**Phase:** 6-Today's Destination Panel
**Areas discussed:** Card look, Panel size, Freshness policy

---

## Card look

| Option | Description | Selected |
|--------|-------------|----------|
| A · Full-bleed postcard | Image fills the tile; city/country + hook overlaid over a bottom gradient scrim | ✓ |
| B · Image-top stacked | Hero image across the top, text on solid card below | |
| C · Compact thumbnail | Small image thumbnail beside the text; image as accent | |

**User's choice:** A — Full-bleed postcard ("full bleed looks perfect").
**Notes:** Chosen from a rendered HTML mockup of all three variants using the real Valletta hero image + hook (`mockup/mockup.html`, screenshot delivered). The "polished, looked at every day" goal favored the most striking option.

---

## Panel size

| Option | Description | Selected |
|--------|-------------|----------|
| Tall 1×2 | Same footprint as Uptime/Email; gives the photo a real hero area | ✓ |
| Standard 1×1 | Compact single cell like Weather/Quick Links | |

**User's choice:** Tall 1×2.
**Notes:** Best pairing for the full-bleed look. Column placement left to Claude/UI-spec for grid balance.

---

## Freshness policy

| Option | Description | Selected |
|--------|-------------|----------|
| Newest + stale badge | Always show newest; small "⚠ from <date>" badge if not today | |
| Always newest, no badge | Show the most recent pick with no date indicator | ✓ |
| Require today's date | Only show a pick dated today, else empty "brewing" state | |

**User's choice:** Always newest, no badge.
**Notes:** Simplest. The overnight agent means "newest" is effectively "today's" on a normal morning; user opted against the staleness badge.

---

## Claude's Discretion

- Column placement in the 3-column bento grid (keep layout balanced).
- Exact hero-image serving mechanism (path-traversal-safe route scoped to `<vaultPath>/Attachments/`).
- Empty/error-state copy + skeleton design (mockup used "Today's pick is brewing").
- Scrim opacity/gradient tuning and hook line-clamp count.

## Deferred Ideas

- `obsidian://` click-through to open the full note (TRV-F1, Future).
- Stale/"from <date>" badge (mocked, considered, not chosen — revisit if late runs become annoying).
- Extra metadata: best time, region, themes (TRV-F2). Photo gallery beyond hero (TRV-F3). Multi-day history view.
