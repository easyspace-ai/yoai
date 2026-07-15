import type { AppCatalogEntry } from './types.ts'

/**
 * Stub app catalog — Phase 4 placeholder for remote registry integration.
 */
export const APP_CATALOG_STUB: AppCatalogEntry[] = [
  {
    id: 'hello-world',
    name: 'Hello World',
    description: 'Minimal reference app demonstrating the Craft App Platform.',
    version: '1.0.0',
    repository: 'https://github.com/craftdocs/craft-app-hello-world',
  },
  {
    id: 'rss',
    name: 'RSS Reader',
    description: 'Subscribe to RSS/Atom feeds, browse articles, and share context with Chat.',
    version: '1.0.0',
    repository: 'https://github.com/craftdocs/craft-agents-oss/tree/main/examples/apps/rss',
  },
  {
    id: 'knowledge',
    name: 'Knowledge Base',
    description: 'Save articles, manage bookmarks, and organize markdown notes with full-text search.',
    version: '1.0.0',
    repository: 'https://github.com/craftdocs/craft-agents-oss/tree/main/examples/apps/knowledge',
  },
  {
    id: 'workflow',
    name: 'Workflow',
    description: 'Visual workflow editor with triggers, AI agents, loops, and automation orchestration.',
    version: '1.0.0',
    repository: 'https://github.com/craftdocs/craft-agents-oss/tree/main/examples/apps/workflow',
  },
]

export function getAppCatalog(): AppCatalogEntry[] {
  return APP_CATALOG_STUB
}

export function findCatalogEntry(appId: string): AppCatalogEntry | undefined {
  return APP_CATALOG_STUB.find(e => e.id === appId)
}
