import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'fs'
import { join } from 'path'
import { getWorkspaceCraftDir } from './paths.ts'

export function getWorkbenchLayoutDir(workspaceRoot: string): string {
  return join(getWorkspaceCraftDir(workspaceRoot), 'layouts')
}

export function getWorkbenchLayoutPath(workspaceRoot: string, appId: string): string {
  return join(getWorkbenchLayoutDir(workspaceRoot), `${appId}.json`)
}

export function loadWorkbenchLayout(
  workspaceRoot: string,
  appId: string,
): Record<string, unknown> | null {
  const path = getWorkbenchLayoutPath(workspaceRoot, appId)
  if (!existsSync(path)) return null
  try {
    const raw = readFileSync(path, 'utf-8')
    return JSON.parse(raw) as Record<string, unknown>
  } catch {
    return null
  }
}

export function saveWorkbenchLayout(
  workspaceRoot: string,
  appId: string,
  layout: Record<string, unknown>,
): void {
  const dir = getWorkbenchLayoutDir(workspaceRoot)
  mkdirSync(dir, { recursive: true })
  writeFileSync(getWorkbenchLayoutPath(workspaceRoot, appId), JSON.stringify(layout, null, 2), 'utf-8')
}

export function deleteWorkbenchLayout(workspaceRoot: string, appId: string): void {
  const path = getWorkbenchLayoutPath(workspaceRoot, appId)
  if (!existsSync(path)) return
  try {
    unlinkSync(path)
  } catch {
    // best-effort
  }
}
