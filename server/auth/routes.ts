/**
 * server/auth/routes.ts — OAuth consent redirect, token exchange callback, and auth status.
 *
 * Routes:
 *   GET /auth/google   → 302 to Google consent screen (gmail.modify + calendar.readonly, offline)
 *   GET /auth/callback → Exchange auth code → store refresh token in Keychain + access token in SQLite
 *                        → redirect to http://localhost:5173 (frontend)
 *   GET /auth/status   → { authenticated: boolean } based on Keychain presence
 *
 * Security notes:
 *   T-04-07: Refresh token stored ONLY in macOS Keychain via @napi-rs/keyring (never SQLite).
 *   T-04-08: CSRF state parameter ACCEPTED for this single-user local app — callback is bound
 *            to localhost:4000 and the only user is the machine owner. Risk accepted per
 *            RESEARCH.md Security Domain.
 *   T-04-09: Access token stays server-side in SQLite — never sent to browser.
 *   T-04-10: setPassword guarded on tokens.refresh_token presence (Pitfall 2 — tokens only
 *            returned once; never overwrite Keychain with null from a re-auth without consent).
 *   T-04-11: Missing/invalid `code` → 400; no code path executes token exchange without a code.
 */
import { Hono } from 'hono'
import { Entry } from '@napi-rs/keyring'
import { db } from '../db/client.js'
import { googleTokens } from '../db/schema.js'
import { createOAuth2Client, isAuthenticated, reseedOAuth2Client } from './oauth.js'

export const authRoute = new Hono()

const KEYCHAIN_SERVICE = 'dailydash'
const KEYCHAIN_ACCOUNT = 'google-refresh-token'

/**
 * GET /api/auth/google
 * Redirects the browser to the Google OAuth2 consent screen.
 * Scopes (gmail.modify + calendar.readonly) and access_type=offline are injected
 * by createOAuth2Client()'s wrapped generateAuthUrl — no override needed here.
 * prompt=consent forces Google to re-issue a refresh token on re-authentication (A4).
 *
 * Routes include the /api prefix because authRoute is mounted at '/' in app.ts
 * (not /api — see app.ts). This ensures the test harness (authRoute.fetch with full URLs)
 * and the real app both resolve to /api/auth/...
 */
authRoute.get('/api/auth/google', (c) => {
  const client = createOAuth2Client()
  const url = client.generateAuthUrl({
    prompt: 'consent',
  })
  return c.redirect(url)
})

/**
 * GET /api/auth/callback
 * Receives the authorization code from Google after user consent.
 * Exchanges the code for tokens, stores them, then redirects to the frontend.
 *
 * Storage split (T-04-07):
 *   - refresh_token (long-lived) → macOS Keychain via @napi-rs/keyring Entry
 *   - access_token + expiry (short-lived, 1h) → SQLite google_tokens table (upsert)
 *
 * T-04-10: setPassword is called ONLY when tokens.refresh_token is present in the response.
 * T-04-08: CSRF state param not validated — accepted risk for single-user local app.
 */
authRoute.get('/api/auth/callback', async (c) => {
  const code = c.req.query('code')
  if (!code) {
    return c.json({ error: 'Missing code' }, 400)
  }

  // CR-01: Token exchange is the single most likely failure in the OAuth flow —
  // auth codes are single-use and short-lived, so invalid_grant / clock skew /
  // network failure are all realistic. An unhandled rejection here produces a raw
  // 500 with googleapis error detail leaked to the browser (BFF violation) and
  // strands the user on the callback URL with no path back to Connect/Reconnect.
  // Catch it, log only the error TYPE (never the detail), and redirect back to the
  // app so the panel renders its Connect/Reconnect state.
  let tokens: Awaited<ReturnType<ReturnType<typeof createOAuth2Client>['getToken']>>['tokens']
  try {
    const client = createOAuth2Client()
    ;({ tokens } = await client.getToken(code))
  } catch (err) {
    console.error(
      '[dailydash] OAuth token exchange failed:',
      err instanceof Error ? err.name : 'unknown',
    )
    return c.redirect('http://localhost:5173?authError=1')
  }

  // Store refresh token in macOS Keychain — ONLY if present in this response (Pitfall 2 / T-04-10)
  if (tokens.refresh_token) {
    try {
      const entry = new Entry(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT)
      entry.setPassword(tokens.refresh_token)
    } catch {
      console.error('[dailydash] Failed to persist refresh token to Keychain')
    }
  }

  // Upsert access token + expiry in SQLite (id=1 single-row design)
  if (tokens.access_token) {
    db.insert(googleTokens)
      .values({
        id: 1,
        accessToken: tokens.access_token,
        tokenExpiryTs: tokens.expiry_date ?? null,
      })
      .onConflictDoUpdate({
        target: googleTokens.id,
        set: {
          accessToken: tokens.access_token,
          tokenExpiryTs: tokens.expiry_date ?? null,
        },
      })
      .run()
  }

  // WR-01: Re-seed the long-lived singleton from the just-persisted tokens so a
  // provider that ran (and cached an empty _client) before this auth completes
  // picks up the new refresh token immediately — no process restart needed.
  try {
    await reseedOAuth2Client()
  } catch {
    // Best-effort: a failed re-seed only defers pickup to the next process start;
    // it must never turn a successful auth into an error response.
    console.error('[dailydash] Failed to re-seed OAuth2 client after callback')
  }

  // Redirect back to the frontend after successful auth
  return c.redirect('http://localhost:5173')
})

/**
 * GET /api/auth/status
 * Returns { authenticated: boolean } — true iff a refresh token exists in the Keychain.
 * Used by the frontend to decide whether to show the Connect state (no tokens) vs
 * the Reconnect state (tokens exist but API calls are failing with AUTH_ERROR).
 */
authRoute.get('/api/auth/status', (c) => {
  return c.json({ authenticated: isAuthenticated() })
})
