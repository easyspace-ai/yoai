import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { defaultWorkflowSettings, normalizeWorkflow, normalizeWorkflowSettings } from './normalize.ts'
import type { WorkflowSettingsV1, WorkflowV1 } from './types.ts'

export const WORKFLOWS_DIR = 'workflows'
export const SETTINGS_FILE = 'settings.json'

export function workflowsDir(workspaceRoot: string): string {
  return join(workspaceRoot, '.craft', WORKFLOWS_DIR)
}

export function ensureWorkflowsDir(workspaceRoot: string): string {
  const dir = workflowsDir(workspaceRoot)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

export function workflowFilePath(workspaceRoot: string, workflowId: string): string {
  return join(workflowsDir(workspaceRoot), `${workflowId}.json`)
}

export function settingsFilePath(workspaceRoot: string): string {
  return join(workflowsDir(workspaceRoot), SETTINGS_FILE)
}

export function loadWorkflowSettings(workspaceRoot: string, now = new Date().toISOString()): WorkflowSettingsV1 {
  ensureWorkflowsDir(workspaceRoot)
  const path = settingsFilePath(workspaceRoot)
  if (!existsSync(path)) return defaultWorkflowSettings(now)
  try {
    const raw = JSON.parse(readFileSync(path, 'utf-8'))
    return normalizeWorkflowSettings(raw, now)
  } catch {
    return defaultWorkflowSettings(now)
  }
}

export function saveWorkflowSettings(workspaceRoot: string, settings: WorkflowSettingsV1): void {
  ensureWorkflowsDir(workspaceRoot)
  writeFileSync(settingsFilePath(workspaceRoot), `${JSON.stringify(settings, null, 2)}\n`, 'utf-8')
}

export function listWorkflowIds(workspaceRoot: string): string[] {
  ensureWorkflowsDir(workspaceRoot)
  return readdirSync(workflowsDir(workspaceRoot))
    .filter(name => name.endsWith('.json') && name !== SETTINGS_FILE)
    .map(name => name.slice(0, -5))
}

export function loadWorkflow(workspaceRoot: string, workflowId: string, now = new Date().toISOString()): WorkflowV1 | null {
  const path = workflowFilePath(workspaceRoot, workflowId)
  if (!existsSync(path)) return null
  try {
    const raw = JSON.parse(readFileSync(path, 'utf-8'))
    return normalizeWorkflow(raw, 0, now)
  } catch {
    return null
  }
}

export function listWorkflows(workspaceRoot: string, now = new Date().toISOString()): WorkflowV1[] {
  return listWorkflowIds(workspaceRoot)
    .map(id => loadWorkflow(workspaceRoot, id, now))
    .filter((wf): wf is WorkflowV1 => Boolean(wf))
}

export function saveWorkflow(workspaceRoot: string, workflow: WorkflowV1): WorkflowV1 {
  ensureWorkflowsDir(workspaceRoot)
  const now = new Date().toISOString()
  const normalized = normalizeWorkflow({ ...workflow, updatedAt: now }, 0, now)
  writeFileSync(workflowFilePath(workspaceRoot, normalized.id), `${JSON.stringify(normalized, null, 2)}\n`, 'utf-8')
  return normalized
}

export function deleteWorkflow(workspaceRoot: string, workflowId: string): boolean {
  const path = workflowFilePath(workspaceRoot, workflowId)
  if (!existsSync(path)) return false
  unlinkSync(path)
  return true
}

export function generateWorkflowId(): string {
  return `wf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}
