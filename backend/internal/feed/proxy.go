package feed

import (
	"database/sql"
	"fmt"
	"log"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/mmcdole/gofeed"
)

// ─── Source Data Methods ──────────────────────────────────────────────

// ListSourcesData returns all feed sources with their unread counts.
func (h *Handler) ListSourcesData() ([]FeedSource, error) {
	rows, err := h.db.Query(`
		SELECT s.id, s.title, s.url, s.folder, s.fetch_interval, s.last_fetched_at,
		       COUNT(CASE WHEN a.is_read = 0 THEN 1 END) as unread_count
		FROM feed_sources s
		LEFT JOIN feed_articles a ON a.source_id = s.id
		GROUP BY s.id
		ORDER BY s.folder, s.title
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var sources []FeedSource
	for rows.Next() {
		var s FeedSource
		if err := rows.Scan(&s.ID, &s.Title, &s.URL, &s.Folder, &s.FetchInterval, &s.LastFetchedAt, &s.UnreadCount); err != nil {
			return nil, err
		}
		sources = append(sources, s)
	}
	if sources == nil {
		sources = []FeedSource{}
	}
	return sources, nil
}

// AddSourceData subscribes to a new RSS feed and returns the created source.
func (h *Handler) AddSourceData(rawURL, title, folder string) (*FeedSource, error) {
	if rawURL == "" {
		return nil, fmt.Errorf("url is required")
	}

	// Resolve rsshub:// URLs
	resolvedURL := h.resolveRsshubURL(rawURL)

	// Fetch and parse feed
	feedTitle := title
	var items []*gofeed.Item

	fp := gofeed.NewParser()
	fp.UserAgent = "Workbench/1.0"
	parsed, err := fp.ParseURL(resolvedURL)
	if err != nil {
		log.Printf("failed to fetch feed %s: %v", resolvedURL, err)
		if feedTitle == "" {
			feedTitle = resolvedURL
		}
	} else {
		if feedTitle == "" {
			feedTitle = parsed.Title
		}
		items = parsed.Items
		log.Printf("fetched feed %q: %d articles", feedTitle, len(items))
	}

	id := uuid.New().String()
	now := time.Now().UTC().Format(time.RFC3339)
	nowMs := time.Now().UnixMilli()

	_, err = h.db.Exec(
		"INSERT INTO feed_sources (id, title, url, folder, fetch_interval, last_fetched_at) VALUES (?, ?, ?, ?, 3600, ?)",
		id, feedTitle, rawURL, folder, now,
	)
	if err != nil {
		return nil, err
	}

	// Insert articles
	h.persistArticles(id, feedTitle, rawURL, items, nowMs)

	return &FeedSource{
		ID:            id,
		Title:         feedTitle,
		URL:           rawURL,
		Folder:        folder,
		FetchInterval: 3600,
		LastFetchedAt: &now,
	}, nil
}

// DeleteSourceData removes a feed subscription by ID.
func (h *Handler) DeleteSourceData(sourceID string) error {
	res, err := h.db.Exec("DELETE FROM feed_sources WHERE id = ?", sourceID)
	if err != nil {
		return err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return fmt.Errorf("source not found")
	}
	return nil
}

// RenameSourceData renames a feed source.
func (h *Handler) RenameSourceData(sourceID, title string) error {
	if title == "" {
		return fmt.Errorf("title is required")
	}
	res, err := h.db.Exec("UPDATE feed_sources SET title = ? WHERE id = ?", title, sourceID)
	if err != nil {
		return err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return fmt.Errorf("source not found")
	}
	return nil
}

// RefreshSourceData re-fetches a feed source and returns the count of new articles.
func (h *Handler) RefreshSourceData(sourceID string) (int, error) {
	var url, title string
	err := h.db.QueryRow("SELECT url, title FROM feed_sources WHERE id = ?", sourceID).Scan(&url, &title)
	if err != nil {
		if err == sql.ErrNoRows {
			return 0, fmt.Errorf("source not found")
		}
		return 0, err
	}

	resolvedURL := h.resolveRsshubURL(url)
	fp := gofeed.NewParser()
	fp.UserAgent = "Workbench/1.0"
	parsed, err := fp.ParseURL(resolvedURL)
	if err != nil {
		return 0, fmt.Errorf("failed to fetch feed: %w", err)
	}

	nowMs := time.Now().UnixMilli()
	h.db.Exec("UPDATE feed_sources SET last_fetched_at = datetime(?, 'unixepoch') WHERE id = ?", nowMs/1000, sourceID)

	count := h.persistArticles(sourceID, title, url, parsed.Items, nowMs)
	return count, nil
}

// ─── Article Data Methods ─────────────────────────────────────────────

// ListArticlesData returns articles for a specific source.
func (h *Handler) ListArticlesData(sourceID string) ([]FeedArticle, error) {
	h.ensureFresh(sourceID)

	rows, err := h.db.Query(
		"SELECT "+feedArticleCols+" FROM feed_articles WHERE source_id = ? ORDER BY COALESCE(pub_ts, 0) DESC LIMIT 200",
		sourceID,
	)
	if err != nil {
		return nil, err
	}
	return scanArticles(rows)
}

// ListAllArticlesData returns all articles with optional filter (unread, starred, today, all).
func (h *Handler) ListAllArticlesData(filter string) ([]FeedArticle, error) {
	var (
		rows *sql.Rows
		err  error
	)

	switch filter {
	case "unread":
		rows, err = h.db.Query(
			"SELECT " + feedArticleCols + " FROM feed_articles WHERE is_read = 0 ORDER BY COALESCE(pub_ts, 0) DESC LIMIT 200",
		)
	case "starred":
		rows, err = h.db.Query(
			"SELECT " + feedArticleCols + " FROM feed_articles WHERE is_starred = 1 ORDER BY COALESCE(starred_at, 0) DESC LIMIT 200",
		)
	case "today":
		now := time.Now()
		midnight := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
		rows, err = h.db.Query(
			"SELECT "+feedArticleCols+" FROM feed_articles WHERE pub_ts >= ? ORDER BY pub_ts DESC LIMIT 200",
			midnight.UnixMilli(),
		)
	default:
		rows, err = h.db.Query(
			"SELECT " + feedArticleCols + " FROM feed_articles ORDER BY COALESCE(pub_ts, 0) DESC LIMIT 200",
		)
	}
	if err != nil {
		return nil, err
	}
	return scanArticles(rows)
}

// MarkReadData marks an article as read.
func (h *Handler) MarkReadData(articleID string) error {
	res, err := h.db.Exec("UPDATE feed_articles SET is_read = 1 WHERE id = ?", articleID)
	if err != nil {
		return err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return fmt.Errorf("article not found")
	}
	return nil
}

// ToggleStarData toggles the star status of an article.
func (h *Handler) ToggleStarData(articleID string) error {
	nowMs := time.Now().UnixMilli()
	res, err := h.db.Exec(
		`UPDATE feed_articles SET is_starred = 1 - is_starred,
		 starred_at = CASE WHEN is_starred = 0 THEN ? ELSE NULL END
		 WHERE id = ?`, nowMs, articleID,
	)
	if err != nil {
		return err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return fmt.Errorf("article not found")
	}
	return nil
}

// SearchArticlesData searches articles by query string.
func (h *Handler) SearchArticlesData(query string) ([]FeedArticle, error) {
	if strings.TrimSpace(query) == "" {
		return nil, fmt.Errorf("query is required")
	}

	// Try FTS5 first, fall back to LIKE
	rows, err := h.db.Query(
		"SELECT "+feedArticleCols+" FROM feed_articles WHERE id IN (SELECT rowid FROM feed_articles_fts WHERE content MATCH ?) ORDER BY COALESCE(pub_ts, 0) DESC LIMIT 100",
		query,
	)
	if err != nil {
		// Fallback to LIKE search
		likeQ := "%" + query + "%"
		rows, err = h.db.Query(
			"SELECT "+feedArticleCols+" FROM feed_articles WHERE title LIKE ? OR summary LIKE ? OR content LIKE ? ORDER BY COALESCE(pub_ts, 0) DESC LIMIT 100",
			likeQ, likeQ, likeQ,
		)
		if err != nil {
			return nil, err
		}
	}
	return scanArticles(rows)
}

// ─── Import OPML ──────────────────────────────────────────────────────

// ImportOPMLData imports feeds from an OPML XML string.
func (h *Handler) ImportOPMLData(opmlContent string) (imported int, failed int, total int, err error) {
	urls, err := parseOPML(strings.NewReader(opmlContent))
	if err != nil {
		return 0, 0, 0, fmt.Errorf("failed to parse OPML: %w", err)
	}

	total = len(urls)
	if total == 0 {
		return 0, 0, 0, nil
	}

	imported = 0
	for _, u := range urls {
		resolvedURL := h.resolveRsshubURL(u)

		fp := gofeed.NewParser()
		fp.UserAgent = "Workbench/1.0"
		parsed, err := fp.ParseURL(resolvedURL)
		if err != nil {
			failed++
			continue
		}

		id := uuid.New().String()
		now := time.Now().UTC().Format(time.RFC3339)
		nowMs := time.Now().UnixMilli()

		_, err = h.db.Exec(
			"INSERT INTO feed_sources (id, title, url, folder, fetch_interval, last_fetched_at) VALUES (?, ?, ?, '', 3600, ?)",
			id, parsed.Title, u, now,
		)
		if err != nil {
			failed++
			continue
		}

		h.persistArticles(id, parsed.Title, u, parsed.Items, nowMs)
		imported++
	}

	return imported, failed, total, nil
}
