import { describe, expect, test } from 'bun:test';
import { slugifyStrict, slugFromFeedUrl } from '../slug.ts';

describe('slugifyStrict', () => {
  test('ASCII title produces lowercase hyphenated slug', () => {
    expect(slugifyStrict('Hacker News Front Page')).toBe('hacker-news-front-page');
  });

  test('strips diacritics', () => {
    expect(slugifyStrict('Café RSS')).toBe('cafe-rss');
  });

  test('CJK-only title yields empty then fallback', () => {
    expect(slugifyStrict('少数派', '')).toBe('');
    expect(slugifyStrict('少数派')).toBe('source');
  });

  test('collapses repeated separators', () => {
    expect(slugifyStrict('foo---bar!!baz')).toBe('foo-bar-baz');
  });
});

describe('slugFromFeedUrl', () => {
  test('sspai.com/feed', () => {
    expect(slugFromFeedUrl('https://sspai.com/feed')).toBe('sspai-com-feed');
  });

  test('hnrss.org/frontpage', () => {
    expect(slugFromFeedUrl('https://hnrss.org/frontpage')).toBe('hnrss-org-frontpage');
  });

  test('strips www prefix', () => {
    expect(slugFromFeedUrl('https://www.example.com/rss.xml')).toBe('example-com-rss-xml');
  });
});
