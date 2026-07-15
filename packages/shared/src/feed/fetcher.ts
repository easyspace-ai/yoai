/**
 * RSS/Atom feed fetcher.
 *
 * Minimal XML parser that handles RSS 2.0 and Atom 1.0.
 * No external dependencies — uses regex-based extraction for the
 * shallow XML structure typical of syndication feeds.
 */

import type { FeedFetchResult, FeedItem } from './types.ts';

interface ParsedFeed {
  title: string
  description?: string
  link?: string
  entries: ParsedEntry[]
}

interface ParsedEntry {
  id: string
  title: string
  link: string
  content: string
  summary: string
  author?: string
  publishedAt: number
}

function extractTag(xml: string, tag: string): string | null {
  const match = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'));
  if (!match) return null;
  // Handle CDATA sections
  return match[1]!.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
}

function extractAllTags(xml: string, tag: string): string[] {
  const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'gi');
  const results: string[] = [];
  let match;
  while ((match = regex.exec(xml)) !== null) {
    // Handle CDATA sections
    results.push(match[1]!.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim());
  }
  return results;
}

function stripHtml(html: string): string {
  return html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .trim();
}

function parseDate(dateStr: string): number {
  const parsed = Date.parse(dateStr);
  return isNaN(parsed) ? Date.now() : parsed;
}

function parseGuid(itemXml: string): string {
  return extractTag(itemXml, 'guid') || extractTag(itemXml, 'id') || extractTag(itemXml, 'link') || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function parseLink(itemXml: string, isAtom: boolean): string {
  if (isAtom) {
    const hrefMatch = itemXml.match(/<link[^>]*href=["']([^"']*)["']/);
    return hrefMatch ? hrefMatch[1]! : '';
  }
  return extractTag(itemXml, 'link') || '';
}

function parseRss(xml: string): ParsedFeed | null {
  const channelContent = extractTag(xml, 'channel');
  if (!channelContent) return null;

  const itemContents = extractAllTags(channelContent, 'item');

  const entries: ParsedEntry[] = itemContents.map((itemXml) => {
    const content = extractTag(itemXml, 'content:encoded') || extractTag(itemXml, 'content') || extractTag(itemXml, 'description') || '';
    const summary = extractTag(itemXml, 'description') || content.slice(0, 500);
    return {
      id: parseGuid(itemXml),
      title: extractTag(itemXml, 'title') || '',
      link: parseLink(itemXml, false),
      content: stripHtml(content),
      summary: stripHtml(summary).slice(0, 1000),
      author: extractTag(itemXml, 'author') || extractTag(itemXml, 'dc:creator') || undefined,
      publishedAt: parseDate(extractTag(itemXml, 'pubDate') || ''),
    };
  });

  return {
    title: extractTag(channelContent, 'title') || '',
    description: extractTag(channelContent, 'description') || undefined,
    link: parseLink(channelContent, false) || undefined,
    entries,
  };
}

function parseAtom(xml: string): ParsedFeed | null {
  const feedTag = xml.match(/<feed[^>]*>/i);
  if (!feedTag) return null;

  const entryContents = extractAllTags(xml, 'entry');

  const entries: ParsedEntry[] = entryContents.map((entryXml) => ({
    id: extractTag(entryXml, 'id') || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: extractTag(entryXml, 'title') || '',
    link: parseLink(entryXml, true),
    content: stripHtml(extractTag(entryXml, 'content') || extractTag(entryXml, 'summary') || ''),
    summary: stripHtml(extractTag(entryXml, 'summary') || extractTag(entryXml, 'content') || '').slice(0, 1000),
    author: extractTag(extractTag(entryXml, 'author') || '', 'name') || undefined,
    publishedAt: parseDate(extractTag(entryXml, 'published') || extractTag(entryXml, 'updated') || ''),
  }));

  const linkHref = xml.match(/<link[^>]*href=["']([^"']*)["']/);
  return {
    title: extractTag(xml, 'title') || '',
    description: extractTag(xml, 'subtitle') || undefined,
    link: linkHref ? linkHref[1]! : undefined,
    entries,
  };
}

function detectFormat(xml: string): 'rss' | 'atom' | null {
  // RSS: any <rss> tag (with or without version attribute)
  if (/<rss[\s>]/i.test(xml)) return 'rss';

  // Atom: <feed> tag with Atom namespace (any quoting style, any attribute position)
  if (/xmlns=["']http:\/\/www\.w3\.org\/2005\/Atom["']/i.test(xml)) return 'atom';

  // Fallback: detect by characteristic child elements
  if (/<channel[\s>]/i.test(xml) && /<item[\s>]/i.test(xml)) return 'rss';
  if (/<feed[\s>]/i.test(xml) && /<entry[\s>]/i.test(xml)) return 'atom';

  return null;
}

export async function fetchAndParseFeed(url: string): Promise<FeedFetchResult> {
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'CraftAgents/1.0',
      'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml',
    },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const xml = await response.text();
  const format = detectFormat(xml);

  if (!format) {
    throw new Error('Unrecognized feed format (expected RSS 2.0 or Atom 1.0)');
  }

  const parsed = format === 'rss' ? parseRss(xml) : parseAtom(xml);
  if (!parsed) {
    throw new Error(`Failed to parse ${format.toUpperCase()} feed`);
  }

  const now = Date.now();
  return {
    title: parsed.title,
    description: parsed.description,
    link: parsed.link,
    items: parsed.entries.map((e) => ({
      id: e.id,
      title: e.title,
      url: e.link,
      content: e.content || e.summary,
      summary: e.summary,
      author: e.author,
      publishedAt: e.publishedAt,
    })),
  };
}

export async function fetchFeedItems(
  url: string,
  feedSlug: string,
  existingIds: Set<string>,
): Promise<Omit<FeedItem, 'isRead'>[]> {
  const result = await fetchAndParseFeed(url);
  const now = Date.now();

  return result.items
    .filter((item) => !existingIds.has(item.id))
    .map((item) => ({
      ...item,
      feedSlug,
      fetchedAt: now,
    }));
}
