/**
 * Knowledge Base storage — saved items, bookmarks, and obmd vault CRUD.
 */

import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
} from 'fs'
import { join, dirname, basename, extname } from 'path'
import { randomUUID } from 'crypto'
import type {
  SavedItem,
  SaveItemInput,
  Bookmark,
  AddBookmarkInput,
  TreeNode,
} from './types.ts'
import {
  getKbSavedPath,
  getKbBookmarksPath,
  getObmdRoot,
  getKbCraftDir,
  getDefaultInboxDir,
  getDefaultInboxReadmePath,
  resolveObmdPath,
  toObmdRelativePath,
  validateKbSegment,
  DEFAULT_INBOX_README,
} from './paths.ts'

function readJsonArray<T>(path: string): T[] {
  if (!existsSync(path)) return []
  try {
    const raw = readFileSync(path, 'utf-8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed as T[] : []
  } catch {
    return []
  }
}

function writeJsonArray<T>(path: string, items: T[]): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(items, null, 2), 'utf-8')
}

// ---------------------------------------------------------------------------
// Vault initialization
// ---------------------------------------------------------------------------

export function ensureKbVault(workspaceRoot: string): { created: boolean } {
  let created = false
  const obmdRoot = getObmdRoot(workspaceRoot)
  const kbDir = getKbCraftDir(workspaceRoot)
  const inboxDir = getDefaultInboxDir(workspaceRoot)
  const inboxReadme = getDefaultInboxReadmePath(workspaceRoot)

  if (!existsSync(obmdRoot)) {
    mkdirSync(obmdRoot, { recursive: true })
    created = true
  }
  if (!existsSync(inboxDir)) {
    mkdirSync(inboxDir, { recursive: true })
    created = true
  }
  if (!existsSync(inboxReadme)) {
    writeFileSync(inboxReadme, DEFAULT_INBOX_README, 'utf-8')
    created = true
  }
  if (!existsSync(kbDir)) {
    mkdirSync(kbDir, { recursive: true })
    created = true
  }
  if (!existsSync(getKbSavedPath(workspaceRoot))) {
    writeJsonArray(getKbSavedPath(workspaceRoot), [])
    created = true
  }
  if (!existsSync(getKbBookmarksPath(workspaceRoot))) {
    writeJsonArray(getKbBookmarksPath(workspaceRoot), [])
    created = true
  }

  return { created }
}

// ---------------------------------------------------------------------------
// Saved items
// ---------------------------------------------------------------------------

export function loadSavedItems(workspaceRoot: string): SavedItem[] {
  return readJsonArray<SavedItem>(getKbSavedPath(workspaceRoot))
}

export function saveSavedItems(workspaceRoot: string, items: SavedItem[]): void {
  writeJsonArray(getKbSavedPath(workspaceRoot), items)
}

export function listSavedItems(workspaceRoot: string): SavedItem[] {
  return loadSavedItems(workspaceRoot).sort((a, b) => b.savedAt - a.savedAt)
}

export function saveItem(workspaceRoot: string, input: SaveItemInput): SavedItem {
  const items = loadSavedItems(workspaceRoot)
  const item: SavedItem = {
    id: randomUUID(),
    savedAt: Date.now(),
    ...input,
  }
  items.unshift(item)
  saveSavedItems(workspaceRoot, items)
  return item
}

export function deleteSavedItem(workspaceRoot: string, itemId: string): boolean {
  const items = loadSavedItems(workspaceRoot)
  const next = items.filter((i) => i.id !== itemId)
  if (next.length === items.length) return false
  saveSavedItems(workspaceRoot, next)
  return true
}

// ---------------------------------------------------------------------------
// Bookmarks
// ---------------------------------------------------------------------------

export function loadBookmarks(workspaceRoot: string): Bookmark[] {
  return readJsonArray<Bookmark>(getKbBookmarksPath(workspaceRoot))
}

export function saveBookmarks(workspaceRoot: string, bookmarks: Bookmark[]): void {
  writeJsonArray(getKbBookmarksPath(workspaceRoot), bookmarks)
}

export function listBookmarks(workspaceRoot: string): Bookmark[] {
  return loadBookmarks(workspaceRoot).sort((a, b) => b.savedAt - a.savedAt)
}

export function addBookmark(workspaceRoot: string, input: AddBookmarkInput): Bookmark {
  const bookmarks = loadBookmarks(workspaceRoot)
  const bookmark: Bookmark = {
    id: randomUUID(),
    savedAt: Date.now(),
    ...input,
  }
  bookmarks.unshift(bookmark)
  saveBookmarks(workspaceRoot, bookmarks)
  return bookmark
}

export function deleteBookmark(workspaceRoot: string, bookmarkId: string): boolean {
  const bookmarks = loadBookmarks(workspaceRoot)
  const next = bookmarks.filter((b) => b.id !== bookmarkId)
  if (next.length === bookmarks.length) return false
  saveBookmarks(workspaceRoot, next)
  return true
}

// ---------------------------------------------------------------------------
// obmd tree
// ---------------------------------------------------------------------------

function isHiddenName(name: string): boolean {
  return name.startsWith('.')
}

function buildTreeNode(workspaceRoot: string, absolutePath: string): TreeNode {
  const relPath = toObmdRelativePath(workspaceRoot, absolutePath)
  const name = basename(absolutePath)
  const stat = statSync(absolutePath)

  if (stat.isDirectory()) {
    const children = readdirSync(absolutePath, { withFileTypes: true })
      .filter((e) => !isHiddenName(e.name))
      .filter((e) => e.isDirectory() || (e.isFile() && extname(e.name) === '.md'))
      .sort((a, b) => {
        if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1
        return a.name.localeCompare(b.name)
      })
      .map((e) => buildTreeNode(workspaceRoot, join(absolutePath, e.name)))

    return { path: relPath, name, type: 'directory', children }
  }

  return { path: relPath, name, type: 'file' }
}

export function listObmdTree(workspaceRoot: string): TreeNode {
  ensureKbVault(workspaceRoot)
  const obmdRoot = getObmdRoot(workspaceRoot)
  return buildTreeNode(workspaceRoot, obmdRoot)
}

export function mkdirObmd(workspaceRoot: string, relativePath: string): TreeNode {
  const segments = relativePath.split('/').filter(Boolean)
  for (const seg of segments) validateKbSegment(seg)

  const absolute = resolveObmdPath(workspaceRoot, relativePath)
  if (existsSync(absolute)) {
    const stat = statSync(absolute)
    if (!stat.isDirectory()) {
      throw new Error(`Path already exists and is not a directory: ${relativePath}`)
    }
    return buildTreeNode(workspaceRoot, absolute)
  }

  mkdirSync(absolute, { recursive: true })
  return buildTreeNode(workspaceRoot, absolute)
}

export function renameObmd(
  workspaceRoot: string,
  oldRelativePath: string,
  newRelativePath: string,
): TreeNode {
  const oldAbs = resolveObmdPath(workspaceRoot, oldRelativePath)
  if (!existsSync(oldAbs)) {
    throw new Error(`Path not found: ${oldRelativePath}`)
  }

  const newSegments = newRelativePath.split('/').filter(Boolean)
  for (const seg of newSegments) validateKbSegment(seg)

  const newAbs = resolveObmdPath(workspaceRoot, newRelativePath)
  if (existsSync(newAbs)) {
    throw new Error(`Destination already exists: ${newRelativePath}`)
  }

  mkdirSync(dirname(newAbs), { recursive: true })
  renameSync(oldAbs, newAbs)
  return buildTreeNode(workspaceRoot, newAbs)
}

export function deleteObmd(workspaceRoot: string, relativePath: string): boolean {
  const absolute = resolveObmdPath(workspaceRoot, relativePath)
  if (!existsSync(absolute)) return false

  const obmdRoot = getObmdRoot(workspaceRoot)
  if (absolute === obmdRoot) {
    throw new Error('Cannot delete obmd root')
  }

  rmSync(absolute, { recursive: true, force: true })
  return true
}

// ---------------------------------------------------------------------------
// Markdown read/write
// ---------------------------------------------------------------------------

export function readNote(workspaceRoot: string, relativePath: string): { path: string; content: string } {
  const absolute = resolveObmdPath(workspaceRoot, relativePath)
  if (!existsSync(absolute)) {
    throw new Error(`Note not found: ${relativePath}`)
  }
  const stat = statSync(absolute)
  if (!stat.isFile()) {
    throw new Error(`Path is not a file: ${relativePath}`)
  }
  if (extname(absolute) !== '.md') {
    throw new Error(`Only .md files can be read as notes: ${relativePath}`)
  }
  const content = readFileSync(absolute, 'utf-8')
  return { path: toObmdRelativePath(workspaceRoot, absolute), content }
}

export function writeNote(
  workspaceRoot: string,
  relativePath: string,
  content: string,
): { path: string; content: string } {
  if (!relativePath.endsWith('.md')) {
    throw new Error('Note path must end with .md')
  }

  const segments = relativePath.split('/').filter(Boolean)
  for (const seg of segments) validateKbSegment(seg)

  const absolute = resolveObmdPath(workspaceRoot, relativePath)
  mkdirSync(dirname(absolute), { recursive: true })
  writeFileSync(absolute, content, 'utf-8')
  return { path: toObmdRelativePath(workspaceRoot, absolute), content }
}

/**
 * List all markdown file paths relative to obmd root.
 */
export function listObmdMarkdownPaths(workspaceRoot: string): string[] {
  ensureKbVault(workspaceRoot)
  const obmdRoot = getObmdRoot(workspaceRoot)
  const results: string[] = []

  function walk(dir: string): void {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (isHiddenName(entry.name)) continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full)
      } else if (entry.isFile() && extname(entry.name) === '.md') {
        results.push(toObmdRelativePath(workspaceRoot, full))
      }
    }
  }

  if (existsSync(obmdRoot)) walk(obmdRoot)
  return results
}

/**
 * Extract a display title from markdown content (first # heading or filename).
 */
export function noteTitleFromContent(relativePath: string, content: string): string {
  const heading = content.match(/^#\s+(.+)$/m)
  if (heading?.[1]) return heading[1].trim()
  const base = basename(relativePath, '.md')
  return base === 'README' ? basename(dirname(relativePath)) || base : base
}
