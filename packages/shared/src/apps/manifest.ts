import { z } from 'zod'
import type { AppManifest, AppManifestV1 } from './types.ts'
import { validateAppManifestV2 } from './manifest-v2.ts'

const AppUiSchema = z.object({
  entry: z.string().min(1),
  layout: z.enum(['full', 'inset', 'panel']).default('full'),
  icon: z.string().optional(),
})

const AppMcpCapabilitySchema = z.object({
  command: z.string().min(1),
  exposeToAgent: z.boolean().optional(),
})

export const AppManifestV1Schema = z.object({
  schemaVersion: z.literal(1).optional().default(1),
  id: z.string().min(1).regex(/^[a-z][a-z0-9-]*$/),
  name: z.string().min(1),
  version: z.string().min(1),
  craftVersion: z.string().min(1),
  ui: AppUiSchema.optional(),
  capabilities: z.object({
    mcp: AppMcpCapabilitySchema.optional(),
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
})

export interface ManifestValidationResult {
  valid: boolean
  manifest?: AppManifest
  errors: string[]
}

export function validateAppManifest(raw: unknown): ManifestValidationResult {
  if (typeof raw === 'object' && raw !== null && (raw as { schemaVersion?: number }).schemaVersion === 2) {
    const v2 = validateAppManifestV2(raw)
    if (v2.valid && v2.manifest) {
      return { valid: true, manifest: v2.manifest, errors: [] }
    }
    return { valid: false, errors: v2.errors }
  }

  const parsed = AppManifestV1Schema.safeParse(raw)
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`),
    }
  }
  return { valid: true, manifest: parsed.data as AppManifestV1, errors: [] }
}

export function isCraftVersionCompatible(manifestCraftVersion: string, appVersion = '0.11.0'): boolean {
  const range = manifestCraftVersion.trim()
  if (range.startsWith('^')) {
    const base = range.slice(1)
    const [major] = base.split('.')
    const [appMajor] = appVersion.split('.')
    return major === appMajor
  }
  if (range.startsWith('>=')) {
    const min = range.slice(2)
    return compareSemver(appVersion, min) >= 0
  }
  return range === appVersion
}

function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}
