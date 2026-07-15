/**
 * Knowledge Base search index and wikilink resolution.
 */

import { existsSync, readFileSync, writeFileSync, statSync } from 'fs'
import { dirname, basename, extname } from 'path'
import { mkdirSync } from 'fs'
import type { KbSearchIndex, KbSearchIndexEntry, SearchResult, WikilinkResolveResult } from './types.ts'
import {
  getKbSearchIndexPath,
  resolveObmdPath,
} from './paths.ts'
import {
  listObmdMarkdownPaths,
  readNote,
  noteTitleFromContent,
  loadSavedItems,
} from './storage.ts'

const SNIPPET_RADIUS = 80

function loadSearchIndex(workspaceRoot: string): KbSearchIndex | null {
  const path = getKbSearchIndexPath(workspaceRoot)
  if (!existsSync(path)) return null
  try {
    const raw = readFileSync(path, 'utf-8')
    return JSON.parse(raw) as KbSearchIndex
  } catch {
    return null
  }
}

function saveSearchIndex(workspaceRoot: string, index: KbSearchIndex): void {
  const path = getKbSearchIndexPath(workspaceRoot)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(index, null, 2), 'utf-8')
}

export function buildSearchIndex(workspaceRoot: string): KbSearchIndex {
  const paths = listObmdMarkdownPaths(workspaceRoot)
  const entries: KbSearchIndexEntry[] = []

  for (const relPath of paths) {
    try {
      const { content } = readNote(workspaceRoot, relPath)
      const absolute = resolveObmdPath(workspaceRoot, relPath)
      const modifiedAt = existsSync(absolute) ? statSync(absolute).mtimeMs : Date.now()
      entries.push({
        path: relPath,
        title: noteTitleFromContent(relPath, content),
        body: content,
        modifiedAt,
      })
    } catch {
      // skip unreadable notes
    }
  }

  const index: KbSearchIndex = { builtAt: Date.now(), entries }
  saveSearchIndex(workspaceRoot, index)
  return index
}

function getOrBuildSearchIndex(workspaceRoot: string, rebuild = false): KbSearchIndex {
  if (!rebuild) {
    const existing = loadSearchIndex(workspaceRoot)
    if (existing) return existing
  }
  return buildSearchIndex(workspaceRoot)
}

function makeSnippet(text: string, query: string): string {
  const lowerText = text.toLowerCase()
  const lowerQuery = query.toLowerCase()
  const idx = lowerText.indexOf(lowerQuery)
  if (idx === -1) {
    const trimmed = text.replace(/\s+/g, ' ').trim()
    return trimmed.length > SNIPPET_RADIUS * 2
      ? `${trimmed.slice(0, SNIPPET_RADIUS * 2)}…`
      : trimmed
  }
  const start = Math.max(0, idx - SNIPPET_RADIUS)
  const end = Math.min(text.length, idx + query.length + SNIPPET_RADIUS)
  let snippet = text.slice(start, end).replace(/\s+/g, ' ').trim()
  if (start > 0) snippet = `…${snippet}`
  if (end < text.length) snippet = `${snippet}…`
  return snippet
}

function scoreMatch(text: string, query: string): number {
  const lowerText = text.toLowerCase()
  const lowerQuery = query.toLowerCase()
  if (lowerText === lowerQuery) return 100
  if (lowerText.startsWith(lowerQuery)) return 80
  if (lowerText.includes(lowerQuery)) return 50
  return 0
}

export function searchKb(
  workspaceRoot: string,
  query: string,
  options?: { limit?: number; rebuildIndex?: boolean },
): SearchResult[] {
  const trimmed = query.trim()
  if (!trimmed) return []

  const limit = options?.limit ?? 50
  const index = getOrBuildSearchIndex(workspaceRoot, options?.rebuildIndex)
  const results: SearchResult[] = []

  for (const entry of index.entries) {
    const titleScore = scoreMatch(entry.title, trimmed) * 2
    const bodyScore = scoreMatch(entry.body, trimmed)
    const pathScore = scoreMatch(entry.path, trimmed)
    const score = Math.max(titleScore, bodyScore, pathScore)
    if (score <= 0) continue

    results.push({
      path: entry.path,
      title: entry.title,
      snippet: makeSnippet(entry.body, trimmed),
      score,
      kind: 'note',
    })
  }

  for (const saved of loadSavedItems(workspaceRoot)) {
    const titleScore = scoreMatch(saved.title, trimmed) * 2
    const tagScore = saved.tags?.some((t) => scoreMatch(t, trimmed) > 0) ? 40 : 0
    const score = Math.max(titleScore, tagScore)
    if (score <= 0) continue

    results.push({
      path: saved.contentRef ?? `saved:${saved.id}`,
      title: saved.title,
      snippet: saved.url ?? saved.content?.slice(0, 160) ?? '',
      score,
      kind: 'saved',
    })
  }

  return results
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .slice(0, limit)
}

/**
 * Parse wikilink target from [[note]] or [[folder/note|alias]].
 */
export function parseWikilinkTarget(link: string): string {
  const trimmed = link.trim()
  const aliasIdx = trimmed.indexOf('|')
  const target = aliasIdx >= 0 ? trimmed.slice(0, aliasIdx) : trimmed
  return target.trim().replace(/\.md$/i, '')
}

/**
 * Resolve a wikilink target to an obmd-relative path.
 */
export function resolveWikilink(workspaceRoot: string, link: string): WikilinkResolveResult {
  const target = parseWikilinkTarget(link)
  const title = target.includes('/')
    ? basename(target)
    : target

  if (!target) {
    return { path: null, title: link }
  }

  const paths = listObmdMarkdownPaths(workspaceRoot)
  const normalizedTarget = target.toLowerCase()

  // Exact path match (with or without .md)
  const exact = paths.find((p) => {
    const withoutExt = p.replace(/\.md$/i, '')
    return withoutExt.toLowerCase() === normalizedTarget
      || p.toLowerCase() === `${normalizedTarget}.md`
  })
  if (exact) {
    return { path: exact, title: noteTitleFromContent(exact, readNote(workspaceRoot, exact).content) }
  }

  // Basename match
  const basenameMatches = paths.filter((p) => {
    const base = basename(p, extname(p)).toLowerCase()
    return base === normalizedTarget || base === basename(normalizedTarget).toLowerCase()
  })

  if (basenameMatches.length === 1) {
    const match = basenameMatches[0]!
    return { path: match, title: noteTitleFromContent(match, readNote(workspaceRoot, match).content) }
  }

  return { path: null, title }
}

export { loadSearchIndex, saveSearchIndex, getOrBuildSearchIndex }
