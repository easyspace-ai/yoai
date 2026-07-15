/**
 * Craft App Platform — shared types
 */

export type AppLayoutMode = 'full' | 'inset' | 'panel'

export interface AppUiManifest {
  entry: string
  layout: AppLayoutMode
  icon?: string
}

export interface AppMcpCapability {
  command: string
  exposeToAgent?: boolean
}

export interface AppCapabilitiesManifest {
  mcp?: AppMcpCapability
}

export interface AppPermissionsManifest {
  network?: { hosts: string[] }
  filesystem?: { scope: 'workspace'; read: boolean; write: boolean }
}

export interface AppActivationManifest {
  events?: string[]
}

export interface AppManifestV1 {
  schemaVersion?: 1
  id: string
  name: string
  version: string
  craftVersion: string
  ui?: AppUiManifest
  capabilities?: AppCapabilitiesManifest
  permissions?: AppPermissionsManifest
  activation?: AppActivationManifest
}

export type { AppManifestV2 } from './manifest-v2.ts'

export type AppManifest = AppManifestV1 | import('./manifest-v2.ts').AppManifestV2

export interface InstalledAppInfo {
  id: string
  name: string
  version: string
  installPath: string
  manifest: AppManifest
  enabled: boolean
  pinned?: boolean
  /** Populated by server-side discovery; used by renderer workbench routing. */
  hasPanelBundle?: boolean
  /** File-backed manifest layouts resolved during server-side discovery. */
  resolvedLayout?: Record<string, unknown> | null
}

export interface WorkspaceAppsConfig {
  enabled?: string[]
  pinned?: string[]
  startupApp?: string
  configs?: Record<string, Record<string, unknown>>
}

export interface AppsLockFile {
  version: 1
  apps: Record<string, string>
}

export interface AppCatalogEntry {
  id: string
  name: string
  description?: string
  version: string
  repository?: string
}

export interface WorkspaceAppProfile {
  id: string
  name: string
  description?: string
  apps: string[]
}

export interface AppsInvokeParams {
  appId: string
  method: string
  params?: Record<string, unknown>
}

export interface AppsInvokeResult {
  ok: boolean
  result?: unknown
  error?: string
}

export interface AppInstallInput {
  sourcePath: string
  version?: string
}
