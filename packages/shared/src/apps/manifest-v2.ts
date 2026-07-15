import { z } from 'zod'

const ActivityBarContributionSchema = z.object({
  icon: z.string().min(1),
  title: z.string().min(1),
  order: z.number().int().optional(),
})

const PanelContributionSchema = z.object({
  title: z.string().min(1),
  component: z.string().min(1),
  shared: z.boolean().optional(),
  constraints: z.object({
    minWidth: z.number().positive().optional(),
    maxWidth: z.number().positive().optional(),
    minHeight: z.number().positive().optional(),
    maxHeight: z.number().positive().optional(),
    closable: z.boolean().optional(),
  }).optional(),
})

const ContributionsSchema = z.object({
  activityBar: ActivityBarContributionSchema.optional(),
  sidebar: z.string().min(1).optional(),
  panels: z.record(z.string(), PanelContributionSchema),
  layout: z.union([z.string().min(1), z.record(z.string(), z.unknown())]),
  sharedPanels: z.array(z.string().min(1)).optional(),
  workspace: z.object({
    dirs: z.array(z.string().min(1)).min(1),
  }).optional(),
})

export const AppManifestV2Schema = z.object({
  schemaVersion: z.literal(2),
  id: z.string().min(1).regex(/^[a-z][a-z0-9-]*$/),
  name: z.string().min(1),
  version: z.string().min(1),
  craftVersion: z.string().min(1),
  contributions: ContributionsSchema,
  capabilities: z.object({
    mcp: z.object({
      command: z.string().min(1),
      exposeToAgent: z.boolean().optional(),
    }).optional(),
  }).optional(),
  permissions: z.object({
    network: z.object({ hosts: z.array(z.string()) }).optional(),
    filesystem: z.object({
      scope: z.literal('workspace'),
      read: z.boolean(),
      write: z.boolean(),
    }).optional(),
  }).optional(),
  activation: z.object({
    events: z.array(z.string()).optional(),
  }).optional(),
  ui: z.object({
    type: z.enum(['panels', 'iframe']).default('panels'),
    entry: z.string().min(1).optional(),
  }).optional(),
})

export type AppManifestV2 = z.infer<typeof AppManifestV2Schema>
export type PanelContribution = z.infer<typeof PanelContributionSchema>

export interface ManifestV2ValidationResult {
  valid: boolean
  manifest?: AppManifestV2
  errors: string[]
}

export function validateAppManifestV2(raw: unknown): ManifestV2ValidationResult {
  const parsed = AppManifestV2Schema.safeParse(raw)
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`),
    }
  }
  return { valid: true, manifest: parsed.data, errors: [] }
}

export function isAppManifestV2(manifest: { schemaVersion?: number }): manifest is AppManifestV2 {
  return manifest.schemaVersion === 2
}
