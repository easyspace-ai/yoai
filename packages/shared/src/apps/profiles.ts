import type { WorkspaceAppProfile } from './types.ts'

/**
 * Stub workspace profile presets — Phase 4 placeholder for bundled app sets.
 */
export const WORKSPACE_APP_PROFILES_STUB: WorkspaceAppProfile[] = [
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Chat only — no additional apps.',
    apps: [],
  },
  {
    id: 'developer',
    name: 'Developer',
    description: 'Starter bundle for development workflows.',
    apps: ['hello-world', 'rss', 'knowledge'],
  },
]

export function getWorkspaceAppProfiles(): WorkspaceAppProfile[] {
  return WORKSPACE_APP_PROFILES_STUB
}

export function findWorkspaceAppProfile(profileId: string): WorkspaceAppProfile | undefined {
  return WORKSPACE_APP_PROFILES_STUB.find(p => p.id === profileId)
}
