import { join } from 'path'
import { homedir, platform, arch } from 'os'
import { CONFIG_DIR } from '../config/paths.ts'

export const GLOBAL_APPS_DIR = join(CONFIG_DIR, 'apps')
export const GLOBAL_APPS_LOCK_PATH = join(GLOBAL_APPS_DIR, 'lock.json')

export function getWorkspaceCraftDir(workspaceRoot: string): string {
  return join(workspaceRoot, '.craft')
}

export function getWorkspaceAppsLockPath(workspaceRoot: string): string {
  return join(getWorkspaceCraftDir(workspaceRoot), 'apps.lock')
}

export function getWorkspaceAppConfigDir(workspaceRoot: string, appId: string): string {
  return join(getWorkspaceCraftDir(workspaceRoot), 'apps', appId)
}

export function getWorkspaceAppConfigPath(workspaceRoot: string, appId: string): string {
  return join(getWorkspaceAppConfigDir(workspaceRoot, appId), 'config.json')
}

export function resolvePlatformBinary(): string {
  const os = platform()
  const cpu = arch()
  if (os === 'darwin') {
    return cpu === 'arm64' ? 'darwin-arm64' : 'darwin-x64'
  }
  if (os === 'linux') {
    return cpu === 'arm64' ? 'linux-arm64' : 'linux-x64'
  }
  if (os === 'win32') {
    return cpu === 'arm64' ? 'win32-arm64' : 'win32-x64'
  }
  return `${os}-${cpu}`
}

export function resolveAppInstallDir(appId: string, version: string): string {
  return join(GLOBAL_APPS_DIR, `${appId}@${version}`)
}

export function parseAppDirName(dirName: string): { id: string; version: string } | null {
  const at = dirName.lastIndexOf('@')
  if (at <= 0) return null
  return { id: dirName.slice(0, at), version: dirName.slice(at + 1) }
}
