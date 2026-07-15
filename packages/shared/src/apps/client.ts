/**
 * Browser-safe Craft App Platform exports.
 *
 * For filesystem-backed discovery, install paths, and lockfiles import from
 * `@craft-agent/shared/apps` in main/server code only.
 */

export type {
  AppLayoutMode,
  AppUiManifest,
  AppMcpCapability,
  AppCapabilitiesManifest,
  AppPermissionsManifest,
  AppActivationManifest,
  AppManifestV1,
  AppManifestV2,
  AppManifest,
  InstalledAppInfo,
  WorkspaceAppsConfig,
  AppsLockFile,
  AppCatalogEntry,
  WorkspaceAppProfile,
  AppsInvokeParams,
  AppsInvokeResult,
  AppInstallInput,
} from './types.ts'

export {
  AppManifestV2Schema,
  validateAppManifestV2,
  isAppManifestV2,
  type ManifestV2ValidationResult,
  type PanelContribution,
} from './manifest-v2.ts'

export {
  AppManifestV1Schema,
  validateAppManifest,
  isCraftVersionCompatible,
  type ManifestValidationResult,
} from './manifest.ts'

export {
  getManifestV2,
  resolveManifestLayout,
  listManifestPanelContributions,
} from './manifest-layout-client.ts'

export { APP_PANEL_BUNDLE_REL_PATH } from './panel-bundle-constants.ts'

export { APP_CATALOG_STUB, getAppCatalog, findCatalogEntry } from './catalog.ts'

export {
  WORKSPACE_APP_PROFILES_STUB,
  getWorkspaceAppProfiles,
  findWorkspaceAppProfile,
} from './profiles.ts'
