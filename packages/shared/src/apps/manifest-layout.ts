import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import type { InstalledAppInfo } from './types.ts'
import {
  getManifestV2,
  listManifestPanelContributions,
} from './manifest-layout-client.ts'

export { getManifestV2, listManifestPanelContributions } from './manifest-layout-client.ts'

export function loadManifestLayoutFromPath(
  installPath: string,
  layoutRef: string,
): Record<string, unknown> | null {
  const layoutPath = join(installPath, layoutRef)
  if (!existsSync(layoutPath)) return null
  try {
    const raw = readFileSync(layoutPath, 'utf-8')
    return JSON.parse(raw) as Record<string, unknown>
  } catch {
    return null
  }
}

export function resolveManifestLayout(app: InstalledAppInfo): Record<string, unknown> | null {
  if (app.resolvedLayout) return app.resolvedLayout

  const manifest = getManifestV2(app)
  if (!manifest) return null

  const layoutRef = manifest.contributions.layout
  if (typeof layoutRef === 'object' && layoutRef !== null) {
    return layoutRef
  }
  if (typeof layoutRef === 'string') {
    return loadManifestLayoutFromPath(app.installPath, layoutRef)
  }
  return null
}
