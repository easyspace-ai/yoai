import type { InstalledAppInfo } from './types.ts'
import { isAppManifestV2, type AppManifestV2 } from './manifest-v2.ts'

export function getManifestV2(app: InstalledAppInfo): AppManifestV2 | null {
  if (!isAppManifestV2(app.manifest)) return null
  return app.manifest
}

/** Resolve inline manifest layout only — file-backed layouts are resolved server-side. */
export function resolveManifestLayout(app: InstalledAppInfo): Record<string, unknown> | null {
  if (app.resolvedLayout) return app.resolvedLayout

  const manifest = getManifestV2(app)
  if (!manifest) return null

  const layoutRef = manifest.contributions.layout
  if (typeof layoutRef === 'object' && layoutRef !== null) {
    return layoutRef
  }
  return null
}

export function listManifestPanelContributions(
  app: InstalledAppInfo,
): Array<{ id: string; title: string; component: string; shared?: boolean }> {
  const manifest = getManifestV2(app)
  if (!manifest) return []

  return Object.entries(manifest.contributions.panels).map(([id, panel]) => ({
    id,
    title: panel.title,
    component: panel.component,
    shared: panel.shared,
  }))
}
