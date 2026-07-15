/**
 * Feed item storage.
 * Items are stored as a JSON array in the source directory.
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import type { FeedItem } from './types.ts';

const FEED_ITEMS_FILE = 'items.json';

function getFeedItemsPath(workspaceRoot: string, feedSlug: string): string {
  return join(workspaceRoot, 'sources', feedSlug, FEED_ITEMS_FILE);
}

export function loadFeedItems(workspaceRoot: string, feedSlug: string): FeedItem[] {
  try {
    const path = getFeedItemsPath(workspaceRoot, feedSlug);
    if (!existsSync(path)) return [];
    const raw = readFileSync(path, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function saveFeedItemsSync(
  workspaceRoot: string,
  feedSlug: string,
  items: FeedItem[],
): void {
  const path = getFeedItemsPath(workspaceRoot, feedSlug);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(items, null, 2), 'utf-8');
}

export function markFeedItemRead(
  workspaceRoot: string,
  feedSlug: string,
  itemId: string,
): void {
  const items = loadFeedItems(workspaceRoot, feedSlug);
  const idx = items.findIndex((i) => i.id === itemId);
  if (idx === -1) return;
  items[idx]!.isRead = true;
  saveFeedItemsSync(workspaceRoot, feedSlug, items);
}

export function markFeedItemUnread(
  workspaceRoot: string,
  feedSlug: string,
  itemId: string,
): void {
  const items = loadFeedItems(workspaceRoot, feedSlug);
  const idx = items.findIndex((i) => i.id === itemId);
  if (idx === -1) return;
  items[idx]!.isRead = false;
  saveFeedItemsSync(workspaceRoot, feedSlug, items);
}

export function getUnreadCount(workspaceRoot: string, feedSlug: string): number {
  const items = loadFeedItems(workspaceRoot, feedSlug);
  return items.filter((i) => !i.isRead).length;
}

export function getExistingItemIds(workspaceRoot: string, feedSlug: string): Set<string> {
  const items = loadFeedItems(workspaceRoot, feedSlug);
  return new Set(items.map((i) => i.id));
}

export function mergeFeedItems(
  workspaceRoot: string,
  feedSlug: string,
  newItems: Omit<FeedItem, 'isRead'>[],
): number {
  const existing = loadFeedItems(workspaceRoot, feedSlug);
  const existingIds = new Set(existing.map((i) => i.id));
  const toAdd: FeedItem[] = [];

  for (const item of newItems) {
    if (!existingIds.has(item.id)) {
      toAdd.push({ ...item, isRead: false });
    }
  }

  if (toAdd.length === 0) return 0;

  const merged = [...toAdd, ...existing].sort((a, b) => b.publishedAt - a.publishedAt);
  saveFeedItemsSync(workspaceRoot, feedSlug, merged);
  return toAdd.length;
}
