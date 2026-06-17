/**
 * Drizzle ORM schema for the dailydash local SQLite database.
 *
 * T-04-01 mitigation: the google_tokens table stores ONLY the short-lived
 * access_token and its expiry timestamp. The refresh_token (long-lived, sensitive)
 * is stored in the macOS Keychain via @napi-rs/keyring and never has a column here.
 *
 * Single-row design: id=1 always. Upsert on auth callback and on token refresh.
 */
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'

export const googleTokens = sqliteTable('google_tokens', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  /** Short-lived Google OAuth2 access token (1h TTL). */
  accessToken: text('access_token'),
  /** Expiry timestamp in milliseconds (Date.getTime()). */
  tokenExpiryTs: integer('token_expiry_ts'),
})
