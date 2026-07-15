import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs'
import { join } from 'path'
import { safeJsonParse } from '../utils/files.ts'
import type { AppsLockFile } from './types.ts'
import { GLOBAL_APPS_LOCK_PATH, getWorkspaceAppsLockPath } from './paths.ts'

const EMPTY_LOCK: AppsLockFile = { version: 1, apps: {} }

export function readGlobalAppsLock(): AppsLockFile {
  return readLockFile(GLOBAL_APPS_LOCK_PATH)
}

export function writeGlobalAppsLock(lock: AppsLockFile): void {
  writeLockFile(GLOBAL_APPS_LOCK_PATH, lock)
}

export function readWorkspaceAppsLock(workspaceRoot: string): AppsLockFile {
  return readLockFile(getWorkspaceAppsLockPath(workspaceRoot))
}

export function writeWorkspaceAppsLock(workspaceRoot: string, lock: AppsLockFile): void {
  writeLockFile(getWorkspaceAppsLockPath(workspaceRoot), lock)
}

export function resolveLockedVersion(
  appId: string,
  workspaceRoot?: string,
): string | null {
  if (workspaceRoot) {
    const wsLock = readWorkspaceAppsLock(workspaceRoot)
    if (wsLock.apps[appId]) return wsLock.apps[appId]
  }
  const globalLock = readGlobalAppsLock()
  return globalLock.apps[appId] ?? null
}

function readLockFile(path: string): AppsLockFile {
  if (!existsSync(path)) return { ...EMPTY_LOCK, apps: {} }
  try {
    const raw = readFileSync(path, 'utf-8')
    const parsed = safeJsonParse(raw) as AppsLockFile | null
    if (!parsed || parsed.version !== 1 || typeof parsed.apps !== 'object') {
      return { ...EMPTY_LOCK, apps: {} }
    }
    return parsed
  } catch {
    return { ...EMPTY_LOCK, apps: {} }
  }
}

function writeLockFile(path: string, lock: AppsLockFile): void {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, JSON.stringify({ version: 1, apps: lock.apps }, null, 2) + '\n', 'utf-8')
}

export function pinAppVersion(
  appId: string,
  version: string,
  scope: 'global' | 'workspace',
  workspaceRoot?: string,
): void {
  if (scope === 'workspace' && workspaceRoot) {
    const lock = readWorkspaceAppsLock(workspaceRoot)
    lock.apps[appId] = version
    writeWorkspaceAppsLock(workspaceRoot, lock)
    return
  }
  const lock = readGlobalAppsLock()
  lock.apps[appId] = version
  writeGlobalAppsLock(lock)
}

export function unpinAppVersion(
  appId: string,
  scope: 'global' | 'workspace',
  workspaceRoot?: string,
): void {
  if (scope === 'workspace' && workspaceRoot) {
    const lock = readWorkspaceAppsLock(workspaceRoot)
    delete lock.apps[appId]
    writeWorkspaceAppsLock(workspaceRoot, lock)
    return
  }
  const lock = readGlobalAppsLock()
  delete lock.apps[appId]
  writeGlobalAppsLock(lock)
}
