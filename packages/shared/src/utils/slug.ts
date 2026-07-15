/**
 * Strict slug utilities for filesystem-safe identifiers.
 * Slugs must match /^[a-z0-9-]+$/ (see validateSourceConfig).
 */

const MAX_SLUG_LENGTH = 50;

/**
 * Convert text to a lowercase alphanumeric + hyphens slug.
 * Strips diacritics via NFKD; non-ASCII letters (e.g. CJK) are removed.
 */
export function slugifyStrict(text: string, fallback = 'source'): string {
  const slug = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .substring(0, MAX_SLUG_LENGTH);

  return slug || fallback;
}

/**
 * Derive a slug seed from a feed URL (hostname + path).
 * e.g. https://sspai.com/feed → sspai-com-feed
 */
export function slugFromFeedUrl(feedUrl: string): string {
  try {
    const url = new URL(feedUrl);
    const host = url.hostname.replace(/^www\./i, '');
    const path = url.pathname.replace(/\/$/, '').replace(/^\//, '');
    const base = path ? `${host}/${path}` : host;
    return slugifyStrict(base);
  } catch {
    return slugifyStrict(feedUrl);
  }
}
