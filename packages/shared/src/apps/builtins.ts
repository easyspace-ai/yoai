import { findCatalogEntry } from './catalog.ts'
import type { AppManifestV1, InstalledAppInfo } from './types.ts'

/**
 * Workbench apps shipped inside the Electron renderer (see builtinApps.ts).
 * They do not require a global ~/.craft-agent/apps install to appear in the picker.
 */
export const BUILTIN_WORKBENCH_APP_IDS = ['knowledge'] as const

export type BuiltinWorkbenchAppId = (typeof BUILTIN_WORKBENCH_APP_IDS)[number]

function createBuiltinManifest(id: string, name: string, version: string): AppManifestV1 {
  return {
    schemaVersion: 1,
    id,
    name,
    version,
    craftVersion: '^0.11.0',
  }
}

export function getBuiltinWorkbenchApps(): InstalledAppInfo[] {
  return BUILTIN_WORKBENCH_APP_IDS.map(id => {
    const catalog = findCatalogEntry(id)
    const name = catalog?.name ?? id
    const version = catalog?.version ?? '1.0.0'
    return {
      id,
      name,
      version,
      installPath: `builtin://${id}`,
      manifest: createBuiltinManifest(id, name, version),
      enabled: true,
      hasPanelBundle: false,
    }
  })
}

export function mergeWithBuiltinApps(installed: InstalledAppInfo[]): InstalledAppInfo[] {
  const installedIds = new Set(installed.map(app => app.id))
  const builtins = getBuiltinWorkbenchApps().filter(app => !installedIds.has(app.id))
  if (builtins.length === 0) return installed
  return [...installed, ...builtins].sort((a, b) => a.name.localeCompare(b.name))
}

export function isBuiltinWorkbenchApp(appId: string): appId is BuiltinWorkbenchAppId {
  return (BUILTIN_WORKBENCH_APP_IDS as readonly string[]).includes(appId)
}
