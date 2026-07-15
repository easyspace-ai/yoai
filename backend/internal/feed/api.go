package feed

import (
	"database/sql"
	"fmt"
	"log"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/jmoiron/sqlx"
	"github.com/mmcdole/gofeed"
)

// Handler handles RSS feed API requests.
type Handler struct {
	db    *sqlx.DB
	cache *FetchCache
}

// NewHandler creates a new feed handler.
func NewHandler(db *sqlx.DB) *Handler {
	h := &Handler{db: db}
	h.cache = NewFetchCache(db, nil)
	return h
}

// StartBackgroundJobs launches the poller and maintenance workers.
func (h *Handler) StartBackgroundJobs() {
	go h.cache.RunPoller(15*time.Minute, 24*time.Hour, 5*time.Minute)
}

// FeedSource represents an RSS subscription.
type FeedSource struct {
	ID            string  `json:"id"`
	Title         string  `json:"title"`
	URL           string  `json:"url"`
	Folder        string  `json:"folder"`
	FetchInterval int     `json:"fetchInterval"`
	LastFetchedAt *string `json:"lastFetchedAt"`
	UnreadCount   int     `json:"unreadCount"`
}

// FeedArticle represents an RSS article.
type FeedArticle struct {
	ID               string  `json:"id"`
	SourceID         string  `json:"sourceId"`
	Title            string  `json:"title"`
	URL              string  `json:"url"`
	Author           string  `json:"author"`
	Summary          string  `json:"summary"`
	Content          string  `json:"content"`
	PublishedAt      *string `json:"publishedAt"`
	PubTs            *int64  `json:"pubTs"`
	IsRead           bool    `json:"isRead"`
	IsStarred        bool    `json:"isStarred"`
	StarredAt        *int64  `json:"starredAt"`
	AudioURL         string  `json:"audioUrl"`
	AudioDuration    string  `json:"audioDuration"`
	ContentUpdatedAt *int64  `json:"contentUpdatedAt"`
}

// feedArticleCols lists feed_articles columns in scan order.
const feedArticleCols = `id, source_id, title, url, author, summary, content,
	published_at, pub_ts, is_read, is_starred, starred_at,
	audio_url, audio_duration, content_updated_at`

func scanArticle(row interface{ Scan(...interface{}) error }) (FeedArticle, error) {
	var a FeedArticle
	var isRead, isStarred int
	var pubTs, starredAt, contentUpdatedAt sql.NullInt64
	var audioURL, audioDuration sql.NullString
	if err := row.Scan(
		&a.ID, &a.SourceID, &a.Title, &a.URL, &a.Author, &a.Summary, &a.Content,
		&a.PublishedAt, &pubTs, &isRead, &isStarred, &starredAt,
		&audioURL, &audioDuration, &contentUpdatedAt,
	); err != nil {
		return a, err
	}
	a.IsRead = isRead == 1
	a.IsStarred = isStarred == 1
	if pubTs.Valid {
		a.PubTs = &pubTs.Int64
	}
	if starredAt.Valid {
		a.StarredAt = &starredAt.Int64
	}
	if contentUpdatedAt.Valid {
		a.ContentUpdatedAt = &contentUpdatedAt.Int64
	}
	a.AudioURL = audioURL.String
	a.AudioDuration = audioDuration.String
	return a, nil
}

func scanArticles(rows *sql.Rows) ([]FeedArticle, error) {
	defer rows.Close()
	var articles []FeedArticle
	for rows.Next() {
		a, err := scanArticle(rows)
		if err != nil {
			return nil, err
		}
		articles = append(articles, a)
	}
	if articles == nil {
		articles = []FeedArticle{}
	}
	return articles, rows.Err()
}

// ─── Source Handlers ─────────────────────────────────────────────────

// ListSources returns all feed sources.
func (h *Handler) ListSources(c *gin.Context) {
	rows, err := h.db.Query(`
		SELECT s.id, s.title, s.url, s.folder, s.fetch_interval, s.last_fetched_at,
		       COUNT(CASE WHEN a.is_read = 0 THEN 1 END) as unread_count
		FROM feed_sources s
		LEFT JOIN feed_articles a ON a.source_id = s.id
		GROUP BY s.id
		ORDER BY s.folder, s.title
	`)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var sources []FeedSource
	for rows.Next() {
		var s FeedSource
		if err := rows.Scan(&s.ID, &s.Title, &s.URL, &s.Folder, &s.FetchInterval, &s.LastFetchedAt, &s.UnreadCount); err != nil {
			c.JSON(500, gin.H{"error": err.Error()})
			return
		}
		sources = append(sources, s)
	}
	if sources == nil {
		sources = []FeedSource{}
	}
	c.JSON(200, sources)
}

// AddSource adds a new feed subscription and fetches its articles.
func (h *Handler) AddSource(c *gin.Context) {
	var input struct {
		Title  string `json:"title"`
		URL    string `json:"url"`
		Folder string `json:"folder"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}
	if input.URL == "" {
		c.JSON(400, gin.H{"error": "url is required"})
		return
	}

	// Resolve rsshub:// URLs
	resolvedURL := h.resolveRsshubURL(input.URL)

	// Fetch and parse feed via cache
	feedTitle := input.Title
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
		id, feedTitle, input.URL, input.Folder, now,
	)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	// Insert articles
	h.persistArticles(id, feedTitle, input.URL, items, nowMs)

	source := FeedSource{
		ID:            id,
		Title:         feedTitle,
		URL:           input.URL,
		Folder:        input.Folder,
		FetchInterval: 3600,
		LastFetchedAt: &now,
	}
	c.JSON(200, source)
}

// DeleteSource removes a feed subscription.
func (h *Handler) DeleteSource(c *gin.Context) {
	sourceID := c.Param("sourceID")
	_, err := h.db.Exec("DELETE FROM feed_sources WHERE id = ?", sourceID)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(200, gin.H{"status": "ok"})
}

// RenameSource renames a feed source.
func (h *Handler) RenameSource(c *gin.Context) {
	sourceID := c.Param("sourceID")
	var input struct {
		Title string `json:"title"`
	}
	if err := c.ShouldBindJSON(&input); err != nil || input.Title == "" {
		c.JSON(400, gin.H{"error": "title is required"})
		return
	}
	_, err := h.db.Exec("UPDATE feed_sources SET title = ? WHERE id = ?", input.Title, sourceID)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(200, gin.H{"status": "ok"})
}

// RefreshSource re-fetches a feed source for new articles.
func (h *Handler) RefreshSource(c *gin.Context) {
	sourceID := c.Param("sourceID")

	var url, title string
	err := h.db.QueryRow("SELECT url, title FROM feed_sources WHERE id = ?", sourceID).Scan(&url, &title)
	if err != nil {
		c.JSON(404, gin.H{"error": "source not found"})
		return
	}

	resolvedURL := h.resolveRsshubURL(url)
	fp := gofeed.NewParser()
	fp.UserAgent = "Workbench/1.0"
	parsed, err := fp.ParseURL(resolvedURL)
	if err != nil {
		c.JSON(502, gin.H{"error": fmt.Sprintf("failed to fetch feed: %v", err)})
		return
	}

	nowMs := time.Now().UnixMilli()
	h.db.Exec("UPDATE feed_sources SET last_fetched_at = datetime(?, 'unixepoch') WHERE id = ?", nowMs/1000, sourceID)

	count := h.persistArticles(sourceID, title, url, parsed.Items, nowMs)
	c.JSON(200, gin.H{"status": "ok", "new_articles": count})
}

// ─── Article Handlers ────────────────────────────────────────────────

// ListArticles returns articles for a source.
func (h *Handler) ListArticles(c *gin.Context) {
	sourceID := c.Param("sourceID")

	// Check freshness and trigger background refresh if stale
	h.ensureFresh(sourceID)

	rows, err := h.db.Query(
		"SELECT "+feedArticleCols+" FROM feed_articles WHERE source_id = ? ORDER BY COALESCE(pub_ts, 0) DESC LIMIT 200",
		sourceID,
	)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	articles, err := scanArticles(rows)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(200, articles)
}

// ListAllArticles returns all articles across sources, with optional filter.
func (h *Handler) ListAllArticles(c *gin.Context) {
	filter := c.Query("filter")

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
		// Today's midnight in epoch ms
		now := time.Now()
		midnight := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location())
		rows, err = h.db.Query(
			"SELECT "+feedArticleCols+" FROM feed_articles WHERE pub_ts >= ? ORDER BY pub_ts DESC LIMIT 200",
			midnight.UnixMilli(),
		)
	case "podcasts":
		rows, err = h.db.Query(
			"SELECT " + feedArticleCols + " FROM feed_articles WHERE audio_url IS NOT NULL AND audio_url != '' ORDER BY COALESCE(pub_ts, 0) DESC LIMIT 200",
		)
	default:
		rows, err = h.db.Query(
			"SELECT " + feedArticleCols + " FROM feed_articles ORDER BY COALESCE(pub_ts, 0) DESC LIMIT 200",
		)
	}
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	articles, err := scanArticles(rows)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(200, articles)
}

// MarkRead marks an article as read.
func (h *Handler) MarkRead(c *gin.Context) {
	articleID := c.Param("articleID")
	_, err := h.db.Exec("UPDATE feed_articles SET is_read = 1 WHERE id = ?", articleID)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(200, gin.H{"status": "ok"})
}

// ToggleStar toggles the star status of an article.
func (h *Handler) ToggleStar(c *gin.Context) {
	articleID := c.Param("articleID")
	nowMs := time.Now().UnixMilli()
	_, err := h.db.Exec(
		`UPDATE feed_articles SET is_starred = 1 - is_starred,
		 starred_at = CASE WHEN is_starred = 0 THEN ? ELSE NULL END
		 WHERE id = ?`, nowMs, articleID,
	)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(200, gin.H{"status": "ok"})
}

// ─── Settings Handlers ───────────────────────────────────────────────

// GetSettings returns feed settings.
func (h *Handler) GetSettings(c *gin.Context) {
	rows, err := h.db.Query("SELECT key, value FROM feed_settings")
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()
	settings := map[string]string{}
	for rows.Next() {
		var k, v string
		if err := rows.Scan(&k, &v); err != nil {
			c.JSON(500, gin.H{"error": err.Error()})
			return
		}
		settings[k] = v
	}
	c.JSON(200, settings)
}

// UpdateSettings updates feed settings.
func (h *Handler) UpdateSettings(c *gin.Context) {
	var input map[string]string
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}
	for k, v := range input {
		h.db.Exec("INSERT OR REPLACE INTO feed_settings (key, value) VALUES (?, ?)", k, v)
	}
	c.JSON(200, gin.H{"status": "ok"})
}

// ─── OPML Import ─────────────────────────────────────────────────────

// ImportOPML handles OPML file upload and imports feeds.
func (h *Handler) ImportOPML(c *gin.Context) {
	file, _, err := c.Request.FormFile("file")
	if err != nil {
		c.JSON(400, gin.H{"error": "file is required"})
		return
	}
	defer file.Close()

	// Parse OPML XML
	urls, err := parseOPML(file)
	if err != nil {
		c.JSON(400, gin.H{"error": fmt.Sprintf("failed to parse OPML: %v", err)})
		return
	}

	if len(urls) == 0 {
		c.JSON(200, gin.H{"imported": 0, "failed": 0, "total": 0})
		return
	}

	imported := 0
	var failed []string
	for _, u := range urls {
		// Try to add the feed
		var input struct {
			Title  string `json:"title"`
			URL    string `json:"url"`
			Folder string `json:"folder"`
		}
		input.URL = u
		resolvedURL := h.resolveRsshubURL(u)

		feedTitle := ""
		fp := gofeed.NewParser()
		fp.UserAgent = "Workbench/1.0"
		parsed, err := fp.ParseURL(resolvedURL)
		if err != nil {
			failed = append(failed, u)
			continue
		}
		feedTitle = parsed.Title

		id := uuid.New().String()
		now := time.Now().UTC().Format(time.RFC3339)
		nowMs := time.Now().UnixMilli()

		_, err = h.db.Exec(
			"INSERT INTO feed_sources (id, title, url, folder, fetch_interval, last_fetched_at) VALUES (?, ?, ?, '', 3600, ?)",
			id, feedTitle, u, now,
		)
		if err != nil {
			// Likely duplicate URL
			failed = append(failed, u)
			continue
		}
		h.persistArticles(id, feedTitle, u, parsed.Items, nowMs)
		imported++
	}

	c.JSON(200, gin.H{
		"imported": imported,
		"failed":   len(failed),
		"total":    len(urls),
		"errors":   failed,
	})
}

// ─── Helpers ─────────────────────────────────────────────────────────

// resolveRsshubURL expands rsshub:// shortcuts.
func (h *Handler) resolveRsshubURL(raw string) string {
	const scheme = "rsshub://"
	if !strings.HasPrefix(raw, scheme) {
		return raw
	}
	base := "http://localhost:1200"
	var v string
	if err := h.db.QueryRow("SELECT value FROM feed_settings WHERE key = 'rsshub_base_url'").Scan(&v); err == nil && v != "" {
		base = v
	}
	base = strings.TrimSuffix(base, "/")
	return base + "/" + raw[len(scheme):]
}

// persistArticles inserts/updates articles from parsed feed items.
// Returns the count of new articles inserted.
func (h *Handler) persistArticles(sourceID, sourceName, sourceURL string, items []*gofeed.Item, nowMs int64) int {
	count := 0
	for i, item := range items {
		// Build deterministic article ID from link
		link := item.Link
		if link == "" {
			link = fmt.Sprintf("%s#%d", sourceURL, i)
		}

		// pub_ts: prefer PublishedParsed, fallback to UpdatedParsed, fallback to nowMs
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

		// Content priority: Content > Description
		content := item.Content
		summary := item.Description
		if content == "" {
			content = item.Description
			summary = ""
		}

		// Sanitize HTML content before storage to prevent XSS and layout breakage.
		content = SanitizeHTML(content)
		if summary != "" {
			summary = SanitizeHTML(summary)
		}

		// Audio detection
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
		_, err := h.db.Exec(`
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
			log.Printf("persist article error: %v", err)
			continue
		}
		count++
	}
	return count
}

// ensureFresh triggers a background refresh if the feed hasn't been fetched within 5 min.
func (h *Handler) ensureFresh(sourceID string) {
	h.cache.EnsureFresh(sourceID)
}
