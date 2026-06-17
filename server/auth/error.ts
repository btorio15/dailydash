/**
 * server/auth/error.ts — shared Google auth-error classification.
 *
 * Mirrors the classification used by the email/calendar providers (Pattern 7 /
 * Pitfall 10): an error is an "auth error" (token revoked/expired) when its message
 * contains `invalid_grant` or `Token has been expired`, or when the underlying
 * googleapis error carries HTTP status 401. Centralizing this keeps the routes
 * (labels, email-modify) and the providers in agreement on what should surface the
 * Reconnect state vs. a generic retry.
 */
export function isGoogleAuthError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err)
  return (
    msg.includes('invalid_grant') ||
    msg.includes('Token has been expired') ||
    (err as { status?: number }).status === 401
  )
}
