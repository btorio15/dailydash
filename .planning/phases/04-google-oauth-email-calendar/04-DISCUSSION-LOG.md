# Phase 4: Google OAuth + Email + Calendar - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-17
**Phase:** 04-google-oauth-email-calendar
**Areas discussed:** OAuth connect & failure UX, Email triage actions, Email list scope + Claude summarization, Calendar event display

---

## OAuth connect & failure UX

### First-run consent trigger
| Option | Description | Selected |
|--------|-------------|----------|
| Connect CTA in panel empty state | Email/Calendar panels render shell with a Connect Google button until authed | ✓ |
| Dedicated one-time setup screen | Full setup screen gates the dashboard | |
| Auto-redirect on first open | First open auto-redirects to consent | |

**User's choice:** Connect CTA in panel empty state (D-01)

### Reconnect / failure UX
| Option | Description | Selected |
|--------|-------------|----------|
| Inline Reconnect in affected panel | Panel-local error + Reconnect; rest of dashboard works | ✓ |
| Global banner | Dashboard-wide disconnect banner | |
| Silent background retry | Auto-retry, error only after repeated failures | |

**User's choice:** Inline per-panel Reconnect (D-02)

---

## Email triage actions

### Action surfacing
| Option | Description | Selected |
|--------|-------------|----------|
| Hover-reveal icon buttons | Icons on hover (+ focus for a11y) | ✓ |
| Always-visible icon buttons | Icons always shown | |
| Kebab (⋮) menu per row | Overflow menu per row | |

**User's choice:** Hover-reveal icon buttons (D-03)

### Update model
| Option | Description | Selected |
|--------|-------------|----------|
| Optimistic + rollback | Instant update, rollback on API failure | ✓ |
| Refetch after confirm | Wait for Gmail, then refetch | |

**User's choice:** Optimistic update + rollback (D-04)

### Label scope
| Option | Description | Selected |
|--------|-------------|----------|
| All Gmail labels in a picker | Fetch labels, searchable picker | ✓ |
| Configured subset from config.json | Pre-listed labels only | |

**User's choice:** All Gmail labels picker (D-05)

### Undo / confirm
| Option | Description | Selected |
|--------|-------------|----------|
| Immediate + undo toast | Instant with undo toast | |
| Immediate, no undo | Instant, no toast/confirm | ✓ |
| Confirm dialog on archive | Prompt before archive | |

**User's choice:** Immediate, no undo (D-06) — Gmail archive is reversible in Gmail

---

## Email list scope + Claude summarization

### Summarization in scope?
| Option | Description | Selected |
|--------|-------------|----------|
| Defer to a later phase | Phase 4 = OAuth + list/count/triage + calendar only | ✓ |
| Include summarization now | Add Claude summaries this phase | |

**User's choice:** Defer summarization (D-07) — keeps the highest-risk phase tighter

### List size & order
| Option | Description | Selected |
|--------|-------------|----------|
| Cap ~25, newest first | True unread count preserved independently | ✓ |
| All unread, newest first | Render everything | |
| Configurable cap in config.json | maxEmails setting | |

**User's choice:** Cap ~25, newest first (D-08)

---

## Calendar event display

### Declined + all-day handling
| Option | Description | Selected |
|--------|-------------|----------|
| Hide declined, all-day pinned top | Cleanest glance view | ✓ |
| Show everything including declined | Complete but cluttered | |

**User's choice:** Hide declined, all-day pinned top (D-09)

### Time format
| Option | Description | Selected |
|--------|-------------|----------|
| 12-hour (9:30 AM) | en-US locale | ✓ |
| 24-hour (09:30) | Compact | |

**User's choice:** 12-hour (D-10)

---

## Claude's Discretion

- Backend provider/route structure for email & calendar (mirror Phase 2–3).
- OAuth mechanics: `googleapis` `OAuth2Client`, redirect URI, auth-callback route, exchange flow.
- Token storage mechanics (keychain refresh token + SQLite access-token metadata) and refresh scheduling.
- Per-panel poll cadence, in-progress event highlight, snippet truncation, label-picker affordance, copy.

## Deferred Ideas

- Claude email summarization → own phase (candidate for `/gsd-ai-integration-phase`).
- Email composing/sending → out of scope (PROJECT.md).
- Undo toast / confirm dialogs for triage → declined, revisit if needed.
- Configured "favorite" label subset → declined in favor of full picker.
- `package.json` missing runtime `dependencies` block → must be fixed during Phase 4 setup (adds `googleapis`, `keyring-node`).
