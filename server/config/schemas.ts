import { z } from 'zod'

export const AppConfigSchema = z.object({
  quickLinks: z
    .array(
      z.object({
        label: z.string(),
        url: z.string().min(1),
        icon: z.string().optional(),
      }),
    )
    .default([]),
  calendarIds: z.array(z.string()).default([]),
  /**
   * WR-06: IANA timezone name (e.g. 'America/Los_Angeles') for the calendar's
   * "today" window. When set, the today midnight-to-midnight boundary and the
   * events.list timeZone are computed in this zone instead of the server's
   * process-local timezone, so all-day events land on the correct day for users
   * whose calendar timezone differs from the server's. Optional — when omitted the
   * provider falls back to the server's local timezone (prior behavior).
   */
  calendarTimeZone: z.string().min(1).optional(),
  projectDirs: z.array(z.string()).default([]),
  agentEndpoints: z.array(z.string().url()).default([]),
  location: z
    .object({
      lat: z.number().optional(),
      lng: z.number().optional(),
    })
    .optional(),
})

export const SecretsConfigSchema = z.object({
  uptimeRobotApiKey: z.string().min(1).optional(),
  anthropicApiKey: z.string().min(1).optional(),
  /** Fallback escape hatch. The real refresh token lives in macOS Keychain via @napi-rs/keyring. */
  googleRefreshToken: z.string().min(1).optional(),
  /** Google OAuth2 client ID — stored in secrets.json, never in git (T-04-02). */
  googleClientId: z.string().min(1).optional(),
  /** Google OAuth2 client secret — stored in secrets.json, never in git (T-04-02). */
  googleClientSecret: z.string().min(1).optional(),
})

export const AppStateSchema = z.object({
  lastOpenedAt: z.string().datetime().optional(),
})

export type AppConfig = z.infer<typeof AppConfigSchema>
export type SecretsConfig = z.infer<typeof SecretsConfigSchema>
export type AppState = z.infer<typeof AppStateSchema>
