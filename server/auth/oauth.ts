/**
 * server/auth/oauth.ts — OAuth2Client singleton + token persistence.
 *
 * - createOAuth2Client(): Constructs a google.auth.OAuth2 client configured with
 *   the redirect URI and the correct Gmail + Calendar scopes. The `generateAuthUrl`
 *   method always includes both scopes + access_type=offline (no caller override needed).
 *
 * - getOAuth2Client(): Lazy singleton. On first call, loads the refresh token from the
 *   macOS Keychain and the access token + expiry from SQLite, then registers the
 *   on('tokens') persistence handler exactly once.
 *
 * - isAuthenticated(): Returns true iff a refresh token exists in the Keychain.
 *   Wraps getPassword() in try/catch per Assumption A5 (may throw if Keychain unavailable).
 *
 * Threat mitigations:
 *   T-04-07: Refresh token stored ONLY in macOS Keychain via @napi-rs/keyring.
 *   T-04-09: Access token stays server-side in SQLite; never sent to browser.
 *   T-04-10: on('tokens') guards against overwriting refresh_token with null (Pitfall 2).
 */
import { google } from 'googleapis'
import { Entry } from '@napi-rs/keyring'
import { db } from '../db/client.js'
import { googleTokens } from '../db/schema.js'
import { loadSecrets } from '../config/loader.js'

const KEYCHAIN_SERVICE = 'dailydash'
const KEYCHAIN_ACCOUNT = 'google-refresh-token'
const REDIRECT_URI = 'http://localhost:4000/api/auth/callback'

export const SCOPES = [
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/calendar.readonly',
]

/**
 * Constructs a new OAuth2Client configured for this app.
 * Client ID + secret come from loadSecrets() (secrets.json) with process.env fallback.
 *
 * The returned client's generateAuthUrl is wrapped to always inject the correct
 * scopes and access_type=offline — callers do not need to pass these.
 */
export function createOAuth2Client() {
  const secrets = (() => {
    try {
      return loadSecrets()
    } catch {
      return {}
    }
  })()

  const clientId =
    secrets.googleClientId ?? process.env.GOOGLE_CLIENT_ID ?? ''
  const clientSecret =
    secrets.googleClientSecret ?? process.env.GOOGLE_CLIENT_SECRET ?? ''

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const raw = new google.auth.OAuth2(clientId, clientSecret, REDIRECT_URI) as any

  // Wrap generateAuthUrl to always inject scopes + access_type=offline (AUTH-01, Pitfall 3).
  // SCOPES and access_type are placed AFTER the caller's opts spread so they are never
  // overridden by a caller passing `scope: []` or `access_type: 'online'`.
  const originalGenerateAuthUrl = raw.generateAuthUrl.bind(raw)
  raw.generateAuthUrl = (opts = {}) => {
    return originalGenerateAuthUrl({
      ...opts,
      access_type: 'offline',
      scope: SCOPES,
    })
  }

  return raw
}

type OAuth2ClientInstance = ReturnType<typeof createOAuth2Client>
let _client: OAuth2ClientInstance | null = null

/**
 * Returns the singleton OAuth2Client, creating and initializing it on first call.
 *
 * Initialization sequence:
 *  1. Create the OAuth2Client via createOAuth2Client().
 *  2. Load the refresh token from the macOS Keychain (getPassword() wrapped in try/catch).
 *  3. If a refresh token exists, load the access token + expiry from SQLite and call
 *     setCredentials() so googleapis can auto-refresh.
 *  4. Register the on('tokens') handler to persist auto-refreshed tokens back to storage.
 *
 * Never call createOAuth2Client() per-request — that loses the singleton's cached
 * credentials and breaks auto-refresh (anti-pattern from RESEARCH.md).
 */
export async function getOAuth2Client(): Promise<OAuth2ClientInstance> {
  if (_client) return _client

  _client = createOAuth2Client()

  // Load refresh token from macOS Keychain (A5: may throw if Keychain unavailable)
  let refreshToken: string | null = null
  try {
    const entry = new Entry(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT)
    refreshToken = entry.getPassword()
  } catch {
    // Keychain unavailable — proceed without credentials (isAuthenticated() returns false)
  }

  if (refreshToken) {
    // Load access token + expiry from SQLite for immediate use without a full refresh
    const row = db.select().from(googleTokens).limit(1).get()
    _client.setCredentials({
      refresh_token: refreshToken,
      access_token: row?.accessToken ?? undefined,
      expiry_date: row?.tokenExpiryTs ?? undefined,
    })
  }

  // Persist auto-refreshed tokens back to storage (AUTH-02).
  // Guard: NEVER overwrite an existing refresh token with null (Pitfall 2).
  _client.on('tokens', (tokens: { refresh_token?: string | null; access_token?: string | null; expiry_date?: number | null }) => {
    if (tokens.refresh_token) {
      // Only store when a new refresh_token is actually present
      try {
        new Entry(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT).setPassword(tokens.refresh_token)
      } catch {
        console.error('[dailydash] Failed to persist refresh token to Keychain')
      }
    }
    if (tokens.access_token) {
      // Upsert the access token row (single-row table, id=1 always).
      // Use INSERT with onConflictDoUpdate so the row is created if it doesn't exist yet
      // (e.g. on('tokens') fires before the callback has inserted the first row).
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
  })

  return _client
}

/**
 * Resets the singleton — for testing only (allows vi.resetModules() to work).
 * Never call this in production code.
 */
export function _resetOAuth2ClientForTesting(): void {
  _client = null
}

/**
 * Re-seeds the long-lived OAuth2Client singleton from current storage.
 *
 * WR-01: The auth callback persists freshly exchanged tokens to Keychain/SQLite via
 * createOAuth2Client() (a throwaway client). If the singleton (`_client`) was already
 * initialized earlier in the process (e.g. a provider ran and cached `_client` with no
 * refresh token), it retains its stale empty credentials until the next process restart,
 * so getOrFetch() keeps short-circuiting to authenticated:false even though the user just
 * authenticated. Calling this after the callback's Keychain/SQLite write drops the stale
 * singleton and rebuilds it from the now-persisted tokens, so subsequent provider calls
 * pick up the new refresh token without a process restart.
 */
export async function reseedOAuth2Client(): Promise<OAuth2ClientInstance> {
  _client = null
  return getOAuth2Client()
}

/**
 * Returns true iff a refresh token exists in the macOS Keychain.
 * Wraps getPassword() in try/catch (Assumption A5: getPassword may throw if
 * Keychain service is unavailable).
 */
export function isAuthenticated(): boolean {
  try {
    const entry = new Entry(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT)
    return entry.getPassword() !== null
  } catch {
    return false
  }
}
