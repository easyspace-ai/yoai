import { existsSync } from 'fs'
import { join } from 'path'
import { APP_PANEL_BUNDLE_REL_PATH } from './panel-bundle-constants.ts'

export { APP_PANEL_BUNDLE_REL_PATH } from './panel-bundle-constants.ts'

export function getAppPanelBundlePath(installPath: string): string {
  return join(installPath, APP_PANEL_BUNDLE_REL_PATH)
}

export function hasAppPanelBundle(installPath: string): boolean {
  return existsSync(getAppPanelBundlePath(installPath))
}

export function getAppPanelsSourceEntry(installPath: string): string | null {
  const entry = join(installPath, 'panels', 'index.ts')
  return existsSync(entry) ? entry : null
}
