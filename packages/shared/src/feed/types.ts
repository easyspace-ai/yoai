/**
 * Feed source types
 */

export interface FeedItem {
  id: string
  feedSlug: string
  title: string
  url: string
  content: string
  summary: string
  author?: string
  publishedAt: number
  fetchedAt: number
  isRead: boolean
}

export interface FeedFetchResult {
  title: string
  description?: string
  link?: string
  items: Omit<FeedItem, 'feedSlug' | 'fetchedAt' | 'isRead'>[]
}
