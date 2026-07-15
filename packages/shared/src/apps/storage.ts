import { existsSync, readFileSync, readdirSync, mkdirSync } from 'fs'
import { join } from 'path'
import { readJsonFileSync } from '../utils/files.ts'
import type { AppManifest, InstalledAppInfo, WorkspaceAppsConfig } from './types.ts'
import {
  GLOBAL_APPS_DIR,
  parseAppDirName,
  resolveAppInstallDir,
  getWorkspaceAppConfigPath,
} from './paths.ts'
import { validateAppManifest } from './manifest.ts'
import { resolveLockedVersion } from './lockfile.ts'
import { hasAppPanelBundle } from './panel-bundle.ts'
import { resolveManifestLayout } from './manifest-layout.ts'
import { mergeWithBuiltinApps } from './builtins.ts'
import type { WorkspaceConfig } from '../workspaces/types.ts'

export function getWorkspaceAppsConfig(config: WorkspaceConfig): WorkspaceAppsConfig {
  return config.apps ?? {}
}

export function loadWorkspaceAppConfig(
  workspaceRoot: string,
  appId: string,
): Record<string, unknown> | null {
  const path = getWorkspaceAppConfigPath(workspaceRoot, appId)
  if (!existsSync(path)) return null
  try {
    return readJsonFileSync<Record<string, unknown>>(path)
  } catch {
    return null
  }
}

export function discoverInstalledApps(workspaceRoot?: string): InstalledAppInfo[] {
  if (!existsSync(GLOBAL_APPS_DIR)) return []

  const entries = readdirSync(GLOBAL_APPS_DIR, { withFileTypes: true })
  const apps: InstalledAppInfo[] = []

  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const parsed = parseAppDirName(entry.name)
    if (!parsed) continue

    const manifestPath = join(GLOBAL_APPS_DIR, entry.name, 'manifest.json')
    if (!existsSync(manifestPath)) continue

    try {
      const raw = readFileSync(manifestPath, 'utf-8')
      const json = JSON.parse(raw) as unknown
      const validation = validateAppManifest(json)
      if (!validation.valid || !validation.manifest) continue

      const locked = resolveLockedVersion(parsed.id, workspaceRoot)
      if (locked && locked !== parsed.version) continue

      const installPath = join(GLOBAL_APPS_DIR, entry.name)
      const appInfo: InstalledAppInfo = {
        id: validation.manifest.id,
        name: validation.manifest.name,
        version: validation.manifest.version,
        installPath,
        manifest: validation.manifest,
        enabled: true,
        hasPanelBundle: hasAppPanelBundle(installPath),
      }
      appInfo.resolvedLayout = resolveManifestLayout(appInfo)
      apps.push(appInfo)
    } catch {
      // skip invalid installs
    }
  }

  return apps.sort((a, b) => a.name.localeCompare(b.name))
}

export function listEnabledApps(
  workspaceConfig: WorkspaceConfig,
  workspaceRoot: string,
): InstalledAppInfo[] {
  const appsConfig = getWorkspaceAppsConfig(workspaceConfig)
  const installed = mergeWithBuiltinApps(discoverInstalledApps(workspaceRoot))
  const enabledSet = new Set(appsConfig.enabled ?? installed.map(a => a.id))
  const pinnedSet = new Set(appsConfig.pinned ?? [])

  return installed
    .filter(app => enabledSet.has(app.id))
    .map(app => ({
      ...app,
      pinned: pinnedSet.has(app.id),
    }))
}

export function ensureAppsDir(): void {
  if (!existsSync(GLOBAL_APPS_DIR)) {
    mkdirSync(GLOBAL_APPS_DIR, { recursive: true })
  }
}

export function getAppManifestFromPath(installPath: string): AppManifest | null {
  const manifestPath = join(installPath, 'manifest.json')
  if (!existsSync(manifestPath)) return null
  try {
    const raw = readFileSync(manifestPath, 'utf-8')
    const validation = validateAppManifest(JSON.parse(raw))
    return validation.valid ? validation.manifest ?? null : null
  } catch {
    return null
  }
}

export function getResolvedInstallPath(appId: string, version: string): string {
  return resolveAppInstallDir(appId, version)
}
