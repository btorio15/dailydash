/**
 * Shared client-side formatting utilities for the Uptime panel and PanelShell.
 * All functions are pure (no side effects, no framework imports).
 * Output strings are locked by UI-SPEC § Copywriting Contract (D-11).
 */

/**
 * Format seconds into "N min" (< 60 min) or "Nh Nm" (>= 60 min).
 * Per UI-SPEC § Digest Entry Format duration formatting rules.
 *
 * Examples:
 *   formatDuration(22 * 60) → "22 min"
 *   formatDuration(72 * 60) → "1h 12m"
 *   formatDuration(120 * 60) → "2h 0m"
 */
export function formatDuration(seconds: number): string {
  const mins = Math.round(seconds / 60)
  if (mins < 60) {
    return `${mins} min`
  }
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return `${h}h ${m}m`
}

/**
 * Compact elapsed-time variant of formatDuration for the Agents panel.
 * Under 60 min renders `Nm` (compact, e.g. `4m`); 60 min or more renders
 * `Nh Nm` (same as formatDuration's >= 60 branch, e.g. `1h 30m`).
 *
 * This is scoped to the Agents elapsed field per 03-UI-SPEC § Elapsed Time
 * (example `4m`). formatDuration itself is intentionally left unchanged
 * because the Uptime digest contract (02-UI-SPEC § Digest Entry Format)
 * locks the long-form `N min` output for outage durations.
 *
 * Examples:
 *   formatDurationCompact(4 * 60)  → "4m"
 *   formatDurationCompact(90 * 60) → "1h 30m"
 *   formatDurationCompact(120 * 60) → "2h 0m"
 */
export function formatDurationCompact(seconds: number): string {
  const mins = Math.round(seconds / 60)
  if (mins < 60) {
    return `${mins}m`
  }
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return `${h}h ${m}m`
}

/**
 * Format a Unix timestamp (seconds) as 12-hour time with no leading zero
 * and no minutes segment when minutes === 0.
 * Uses 'a'/'p' suffix (not 'am'/'pm').
 *
 * Examples:
 *   formatRecoveryTime(timestamp for 7:34 AM)  → "7:34a"
 *   formatRecoveryTime(timestamp for 11:00 AM) → "11a"
 *   formatRecoveryTime(timestamp for 2:00 PM)  → "2p"
 *   formatRecoveryTime(timestamp for 2:15 PM)  → "2:15p"
 *   formatRecoveryTime(timestamp for midnight) → "12a"
 *   formatRecoveryTime(timestamp for noon)     → "12p"
 */
export function formatRecoveryTime(unixSeconds: number): string {
  const d = new Date(unixSeconds * 1000)
  const h = d.getHours()
  const m = d.getMinutes()
  const ampm = h >= 12 ? 'p' : 'a'
  // Convert 24-hour to 12-hour: hour 0 and 12 both map to 12
  const h12 = h % 12 === 0 ? 12 : h % 12
  if (m === 0) {
    return `${h12}${ampm}`
  }
  return `${h12}:${String(m).padStart(2, '0')}${ampm}`
}

/**
 * Format a relative "last updated" caption from an ISO 8601 timestamp string.
 * Returns "Updated just now" for null or timestamps < 60s in the past.
 * Returns "Updated Nm ago" for timestamps >= 60s in the past.
 * Per UI-SPEC § Copywriting Contract (D-11) — locked strings, do not paraphrase.
 *
 * Examples:
 *   formatLastUpdated(null)                             → "Updated just now"
 *   formatLastUpdated(new Date(Date.now()-30000).toISOString()) → "Updated just now"
 *   formatLastUpdated(new Date(Date.now()-120000).toISOString()) → "Updated 2m ago"
 */
export function formatLastUpdated(isoString: string | null): string {
  if (!isoString) return 'Updated just now'
  const diffMs = Date.now() - new Date(isoString).getTime()
  const diffSecs = Math.floor(diffMs / 1000)
  if (diffSecs < 60) return 'Updated just now'
  const diffMins = Math.floor(diffSecs / 60)
  return `Updated ${diffMins}m ago`
}

/**
 * Bare, multi-tier relative-time variant for the Project Notes status line.
 *
 * Unlike formatLastUpdated, this returns NO "Updated " prefix and scales
 * across minute/hour/day tiers, matching 03-UI-SPEC § Status Line
 * (e.g. `Phase 3 · executing · 2d ago`). Used ONLY in buildStatusLine —
 * formatLastUpdated keeps its "Updated …" prefix for caption rows.
 *
 * Tiers:
 *   < 60s        → "just now"
 *   < 60m        → "Nm ago"
 *   < 24h        → "Nh ago"
 *   otherwise    → "Nd ago"
 *
 * Examples:
 *   formatRelativeTime(null)                                  → "just now"
 *   formatRelativeTime(<30s ago>)                             → "just now"
 *   formatRelativeTime(<5m ago>)                              → "5m ago"
 *   formatRelativeTime(<3h ago>)                              → "3h ago"
 *   formatRelativeTime(<2d ago>)                              → "2d ago"
 */
export function formatRelativeTime(isoString: string | null): string {
  if (!isoString) return 'just now'
  const diffMs = Date.now() - new Date(isoString).getTime()
  const diffSecs = Math.floor(diffMs / 1000)
  if (diffSecs < 60) return 'just now'
  const diffMins = Math.floor(diffSecs / 60)
  if (diffMins < 60) return `${diffMins}m ago`
  const diffHours = Math.floor(diffMins / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  return `${diffDays}d ago`
}
