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
