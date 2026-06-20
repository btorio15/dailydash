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
  /**
   * Absolute path to the owner's Obsidian vault root; read-only source for the
   * destination panel. Defaults to ~/Documents/ObsidianVault.
   * Set this in ~/.config/dailydash/config.json to override the default.
   */
  vaultPath: z.string().min(1).optional(),
  /**
   * 260618-rhp: todo-sync synthesizer selection.
   *
   * `synthesizer` selects how TODO.md checklists are generated:
   *   - "claude-code" (DEFAULT, D-01): headless `claude -p` using the user's Max
   *     subscription via OAuth — NO Anthropic API billing, never reads the API key.
   *   - "api": the existing @anthropic-ai/sdk path (requires secrets.anthropicApiKey).
   * `model` is the Claude model alias passed to `claude -p --model <model>`
   * (default "haiku"). The whole object defaults so an absent `todoSync` key yields
   * `{ synthesizer: "claude-code", model: "haiku" }`.
   */
  todoSync: z
    .object({
      synthesizer: z.enum(['claude-code', 'api']).default('claude-code'),
      model: z.string().min(1).default('haiku'),
    })
    // Zod v4: `.prefault({})` feeds `{}` through the object parse when the key is
    // absent, so the inner `.default(...)` values apply → an absent `todoSync` key
    // yields `{ synthesizer: "claude-code", model: "haiku" }` (D-01). Plain
    // `.default({})` would short-circuit the inner field defaults.
    .prefault({}),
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
