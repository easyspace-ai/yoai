/**
 * Knowledge Base path helpers with traversal-safe resolution.
 */

import { join, resolve, relative, normalize, sep, basename } from 'path'
import { getWorkspaceCraftDir } from '../apps/paths.ts'

export const OBMD_DIR = 'obmd'
export const KB_SUBDIR = 'kb'

export const KB_SAVED_FILE = 'saved.json'
export const KB_BOOKMARKS_FILE = 'bookmarks.json'
export const KB_SEARCH_INDEX_FILE = 'search-index.json'
export const KB_CONFIG_FILE = 'config.json'

export const DEFAULT_INBOX_README = `# Inbox

Notes saved to your knowledge base land here by default.
`

export function getObmdRoot(workspaceRoot: string): string {
  return join(workspaceRoot, OBMD_DIR)
}

export function getKbCraftDir(workspaceRoot: string): string {
  return join(getWorkspaceCraftDir(workspaceRoot), KB_SUBDIR)
}

export function getKbSavedPath(workspaceRoot: string): string {
  return join(getKbCraftDir(workspaceRoot), KB_SAVED_FILE)
}

export function getKbBookmarksPath(workspaceRoot: string): string {
  return join(getKbCraftDir(workspaceRoot), KB_BOOKMARKS_FILE)
}

export function getKbSearchIndexPath(workspaceRoot: string): string {
  return join(getKbCraftDir(workspaceRoot), KB_SEARCH_INDEX_FILE)
}

export function getKbConfigPath(workspaceRoot: string): string {
  return join(getKbCraftDir(workspaceRoot), KB_CONFIG_FILE)
}

export function getDefaultInboxDir(workspaceRoot: string): string {
  return join(getObmdRoot(workspaceRoot), 'inbox')
}

export function getDefaultInboxReadmePath(workspaceRoot: string): string {
  return join(getDefaultInboxDir(workspaceRoot), 'README.md')
}

function assertNoTraversal(relativePath: string): void {
  const normalized = normalize(relativePath.replace(/\\/g, '/'))
  if (
    normalized === '..'
    || normalized.startsWith('../')
    || normalized.includes('/../')
    || normalized.includes('\\..\\')
  ) {
    throw new Error('Security Error: path traversal detected')
  }
}

function assertWithinRoot(root: string, target: string, label: string): string {
  const resolvedRoot = resolve(root)
  const resolvedTarget = resolve(target)
  const rel = relative(resolvedRoot, resolvedTarget)
  if (rel.startsWith('..') || rel.includes(`${sep}..`)) {
    throw new Error(`Security Error: path outside ${label}`)
  }
  return resolvedTarget
}

/**
 * Resolve a path relative to the obmd vault root.
 * @param relativePath - Path within obmd (e.g. "inbox/note.md")
 */
export function resolveObmdPath(workspaceRoot: string, relativePath: string): string {
  assertNoTraversal(relativePath)
  const obmdRoot = getObmdRoot(workspaceRoot)
  const target = join(obmdRoot, relativePath)
  return assertWithinRoot(obmdRoot, target, 'obmd vault')
}

/**
 * Resolve a path relative to .craft/kb metadata directory.
 */
export function resolveKbMetaPath(workspaceRoot: string, relativePath: string): string {
  assertNoTraversal(relativePath)
  const kbRoot = getKbCraftDir(workspaceRoot)
  const target = join(kbRoot, relativePath)
  return assertWithinRoot(kbRoot, target, '.craft/kb')
}

/**
 * Convert an absolute path to an obmd-relative path.
 */
export function toObmdRelativePath(workspaceRoot: string, absolutePath: string): string {
  const obmdRoot = resolve(getObmdRoot(workspaceRoot))
  const rel = relative(obmdRoot, resolve(absolutePath))
  if (rel.startsWith('..') || rel.includes(`${sep}..`)) {
    throw new Error('Security Error: path outside obmd vault')
  }
  return rel.split(sep).join('/')
}

/**
 * Validate a single path segment (folder or file name).
 */
export function validateKbSegment(name: string): void {
  if (!name || typeof name !== 'string') {
    throw new Error('Name is required')
  }
  const sanitized = basename(name)
  if (sanitized !== name || name.includes('/') || name.includes('\\')) {
    throw new Error('Security Error: invalid path segment')
  }
  if (name === '.' || name === '..') {
    throw new Error('Security Error: invalid path segment')
  }
}
