package feed

import (
	"database/sql"
	"fmt"
	"log"
	"strings"
	"sync"
	"time"

	"github.com/jmoiron/sqlx"
	"github.com/mmcdole/gofeed"
)

// CacheTTL is the freshness window: a feed fetched within this TTL is fresh.
const CacheTTL = 5 * time.Minute

// defaultConcurrency caps simultaneous fetch+persist chains.
const defaultConcurrency = 6

// FetchCache provides singleflight dedup and TTL freshness for feed fetching.
type FetchCache struct {
	db *sqlx.DB

	mu       sync.Mutex
	inflight map[string]*flight
	sem      chan struct{}
}

type flight struct {
	done chan struct{}
	err  error
}

// NewFetchCache creates a fetch cache over a DB handle.
func NewFetchCache(db *sqlx.DB, _ interface{}) *FetchCache {
	return &FetchCache{
		db:       db,
		inflight: map[string]*flight{},
		sem:      make(chan struct{}, defaultConcurrency),
	}
}

// EnsureFresh triggers a background refresh if the feed hasn't been fetched
// within CacheTTL. If never fetched, it blocks for the first fetch.
func (c *FetchCache) EnsureFresh(sourceID string) {
	var lastFetched sql.NullString
	err := c.db.QueryRow("SELECT last_fetched_at FROM feed_sources WHERE id = ?", sourceID).Scan(&lastFetched)
	if err != nil || !lastFetched.Valid || lastFetched.String == "" {
		c.backgroundRefresh(sourceID)
		return
	}
	// Check if lastFetchedAt is within TTL
	t, parseErr := time.Parse(time.RFC3339, lastFetched.String)
	if parseErr == nil && time.Since(t) < CacheTTL {
		return
	}
	c.backgroundRefresh(sourceID)
}

// backgroundRefresh refreshes a feed in the background without blocking.
func (c *FetchCache) backgroundRefresh(sourceID string) {
	go func() {
		defer func() {
			if r := recover(); r != nil {
				log.Printf("background-refresh panic for %s: %v", sourceID, r)
			}
		}()
		c.refreshSource(sourceID)
	}()
}

// refreshSource fetches and persists a feed via singleflight.
func (c *FetchCache) refreshSource(sourceID string) {
	c.mu.Lock()
	if fl, ok := c.inflight[sourceID]; ok {
		c.mu.Unlock()
		<-fl.done
		return
	}
	fl := &flight{done: make(chan struct{})}
	c.inflight[sourceID] = fl
	c.mu.Unlock()

	fl.err = c.doRefresh(sourceID)

	c.mu.Lock()
	delete(c.inflight, sourceID)
	c.mu.Unlock()
	close(fl.done)
}

func (c *FetchCache) doRefresh(sourceID string) error {
	// Acquire concurrency slot
	c.sem <- struct{}{}
	defer func() { <-c.sem }()

	var url, title string
	err := c.db.QueryRow("SELECT url, title FROM feed_sources WHERE id = ?", sourceID).Scan(&url, &title)
	if err != nil {
		return err
	}

	// Resolve rsshub URL
	resolvedURL := url
	if h := c.resolveRsshubStatic(url); h != "" {
		resolvedURL = h
	}

	fp := gofeedParser()
	parsed, err := fp.ParseURL(resolvedURL)
	if err != nil {
		log.Printf("refresh failed for %s: %v", url, err)
		return err
	}

	feedName := title
	if parsed.Title != "" {
		feedName = parsed.Title
	}

	nowMs := time.Now().UnixMilli()

	// Persist articles and update last_fetched_at atomically
	tx, err := c.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	if err := c.persistInTx(tx, sourceID, feedName, url, parsed.Items, nowMs); err != nil {
		return err
	}
	if _, err := tx.Exec("UPDATE feed_sources SET last_fetched_at = datetime(?, 'unixepoch') WHERE id = ?", nowMs/1000, sourceID); err != nil {
		return err
	}
	return tx.Commit()
}

// RunPoller starts periodic feed refresh and maintenance.
func (c *FetchCache) RunPoller(pollInterval, maintenanceInterval, checkpointInterval time.Duration) {
	// Start polling after a short delay
	time.Sleep(5 * time.Second)
	c.pollAllFeeds()

	pollTicker := time.NewTicker(pollInterval)
	maintenanceTicker := time.NewTicker(maintenanceInterval)
	checkpointTicker := time.NewTicker(checkpointInterval)

	for {
		select {
		case <-pollTicker.C:
			c.pollAllFeeds()
		case <-maintenanceTicker.C:
			c.runMaintenance()
		case <-checkpointTicker.C:
			c.checkpointWAL()
		}
	}
}

func (c *FetchCache) pollAllFeeds() {
	rows, err := c.db.Query("SELECT id FROM feed_sources")
	if err != nil {
		log.Printf("poll: list feeds failed: %v", err)
		return
	}
	defer rows.Close()

	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			continue
		}
		ids = append(ids, id)
	}

	var wg sync.WaitGroup
	for _, id := range ids {
		id := id
		wg.Add(1)
		go func() {
			defer wg.Done()
			c.backgroundRefresh(id)
		}()
	}
	wg.Wait()
}

func (c *FetchCache) runMaintenance() {
	// Clean up orphan articles (sources deleted but articles remain non-starred)
	if res, err := c.db.Exec(
		`DELETE FROM feed_articles WHERE is_starred = 0 AND source_id NOT IN (SELECT id FROM feed_sources)`,
	); err == nil {
		if n, _ := res.RowsAffected(); n > 0 {
			log.Printf("maintenance: removed %d orphan articles", n)
		}
	}
}

func (c *FetchCache) checkpointWAL() {
	var busy, logFrames, checkpointed int
	err := c.db.QueryRow(`PRAGMA wal_checkpoint(TRUNCATE)`).Scan(&busy, &logFrames, &checkpointed)
	if err != nil {
		log.Printf("wal checkpoint failed: %v", err)
	}
}

// resolveRsshubStatic is a static helper for the cache (no handler receiver).
func (c *FetchCache) resolveRsshubStatic(raw string) string {
	const scheme = "rsshub://"
	if !strings.HasPrefix(raw, scheme) {
		return ""
	}
	base := "http://localhost:1200"
	var v string
	if err := c.db.QueryRow("SELECT value FROM feed_settings WHERE key = 'rsshub_base_url'").Scan(&v); err == nil && v != "" {
		base = v
	}
	base = strings.TrimSuffix(base, "/")
	return base + "/" + raw[len(scheme):]
}

// persistInTx persists articles within a transaction.
func (c *FetchCache) persistInTx(tx *sql.Tx, sourceID, sourceName, sourceURL string, items []*gofeed.Item, nowMs int64) error {
	for i, item := range items {
		link := item.Link
		if link == "" {
			link = fmt.Sprintf("%s#%d", sourceURL, i)
		}

		pubTs := nowMs
		var pubAt *string
		if item.PublishedParsed != nil {
			pubTs = item.PublishedParsed.UnixMilli()
			s := item.PublishedParsed.UTC().Format(time.RFC3339)
			pubAt = &s
		} else if item.UpdatedParsed != nil {
			pubTs = item.UpdatedParsed.UnixMilli()
		}

		author := ""
		if item.Author != nil {
			author = item.Author.Name
		}

		content := item.Content
		summary := item.Description
		if content == "" {
			content = item.Description
			summary = ""
		}

		audioURL := ""
		audioDuration := ""
		if item.Enclosures != nil {
			for _, enc := range item.Enclosures {
				if strings.HasPrefix(enc.Type, "audio") {
					audioURL = enc.URL
					break
				}
			}
		}

		articleID := makeArticleID(link, sourceURL, i)
		_, err := tx.Exec(`
			INSERT INTO feed_articles
				(id, source_id, title, url, author, summary, content, published_at, pub_ts, audio_url, audio_duration)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
			ON CONFLICT(id) DO UPDATE SET
				title = excluded.title,
				author = excluded.author,
				summary = excluded.summary,
				content = excluded.content,
				audio_url = excluded.audio_url,
				audio_duration = excluded.audio_duration
			WHERE title IS DISTINCT FROM excluded.title
			   OR summary IS DISTINCT FROM excluded.summary
			   OR content IS DISTINCT FROM excluded.content`,
			articleID, sourceID, item.Title, link, author, summary, content, pubAt, pubTs, audioURL, audioDuration,
		)
		if err != nil {
			return err
		}
	}
	return nil
}
