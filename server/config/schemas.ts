import { z } from 'zod'

export const AppConfigSchema = z.object({
  quickLinks: z
    .array(
      z.object({
        label: z.string(),
        url: z.string().url(),
        icon: z.string().optional(),
      }),
    )
    .default([]),
  calendarIds: z.array(z.string()).default([]),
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
  googleRefreshToken: z.string().min(1).optional(),
})

export const AppStateSchema = z.object({
  lastOpenedAt: z.string().datetime().optional(),
})

export type AppConfig = z.infer<typeof AppConfigSchema>
export type SecretsConfig = z.infer<typeof SecretsConfigSchema>
export type AppState = z.infer<typeof AppStateSchema>
