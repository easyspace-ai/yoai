/**
 * Knowledge Base types and Zod schemas.
 */

import { z } from 'zod'

export const SavedItemTypeSchema = z.enum(['feed_item', 'web_clip', 'note'])
export type SavedItemType = z.infer<typeof SavedItemTypeSchema>

export const SavedItemSourceSchema = z.object({
  app: z.string(),
  feedSlug: z.string().optional(),
  itemId: z.string().optional(),
})
export type SavedItemSource = z.infer<typeof SavedItemSourceSchema>

export const SavedItemSchema = z.object({
  id: z.string(),
  type: SavedItemTypeSchema,
  title: z.string(),
  url: z.string().optional(),
  source: SavedItemSourceSchema.optional(),
  contentRef: z.string().optional(),
  content: z.string().optional(),
  savedAt: z.number(),
  tags: z.array(z.string()).optional(),
})
export type SavedItem = z.infer<typeof SavedItemSchema>

export const SaveItemInputSchema = z.object({
  type: SavedItemTypeSchema,
  title: z.string(),
  url: z.string().optional(),
  source: SavedItemSourceSchema.optional(),
  contentRef: z.string().optional(),
  content: z.string().optional(),
  tags: z.array(z.string()).optional(),
})
export type SaveItemInput = z.infer<typeof SaveItemInputSchema>

export const BookmarkSchema = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string(),
  tags: z.array(z.string()).optional(),
  favicon: z.string().optional(),
  savedAt: z.number(),
})
export type Bookmark = z.infer<typeof BookmarkSchema>

export const AddBookmarkInputSchema = z.object({
  title: z.string(),
  url: z.string(),
  tags: z.array(z.string()).optional(),
  favicon: z.string().optional(),
})
export type AddBookmarkInput = z.infer<typeof AddBookmarkInputSchema>

export const TreeNodeTypeSchema = z.enum(['file', 'directory'])
export type TreeNodeType = z.infer<typeof TreeNodeTypeSchema>

export interface TreeNode {
  path: string
  name: string
  type: TreeNodeType
  children?: TreeNode[]
}

export const TreeNodeSchema: z.ZodType<TreeNode> = z.lazy(() =>
  z.object({
    path: z.string(),
    name: z.string(),
    type: TreeNodeTypeSchema,
    children: z.array(TreeNodeSchema).optional(),
  }),
)

export const SearchResultSchema = z.object({
  path: z.string(),
  title: z.string(),
  snippet: z.string(),
  score: z.number().optional(),
  kind: z.enum(['note', 'saved']).optional(),
})
export type SearchResult = z.infer<typeof SearchResultSchema>

export const WikilinkResolveResultSchema = z.object({
  path: z.string().nullable(),
  title: z.string(),
})
export type WikilinkResolveResult = z.infer<typeof WikilinkResolveResultSchema>

export const KbSearchIndexEntrySchema = z.object({
  path: z.string(),
  title: z.string(),
  body: z.string(),
  modifiedAt: z.number(),
})
export type KbSearchIndexEntry = z.infer<typeof KbSearchIndexEntrySchema>

export const KbSearchIndexSchema = z.object({
  builtAt: z.number(),
  entries: z.array(KbSearchIndexEntrySchema),
})
export type KbSearchIndex = z.infer<typeof KbSearchIndexSchema>
