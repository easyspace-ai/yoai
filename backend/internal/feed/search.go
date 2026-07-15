package feed

import (
	"database/sql"
	"fmt"
	"log"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/jmoiron/sqlx"
)

// InitFTS creates the FTS5 virtual table and triggers if they don't exist.
func InitFTS(db *sqlx.DB) error {
	_, err := db.Exec(`
		CREATE VIRTUAL TABLE IF NOT EXISTS feed_articles_fts USING fts5(
			title,
			summary,
			content,
			content='feed_articles',
			content_rowid='rowid',
			tokenize='porter unicode61'
		);
	`)
	if err != nil {
		return fmt.Errorf("failed to create FTS table: %w", err)
	}

	// Create triggers to keep FTS index in sync
	triggers := []string{
		`CREATE TRIGGER IF NOT EXISTS feed_articles_fts_insert AFTER INSERT ON feed_articles BEGIN
			INSERT INTO feed_articles_fts(rowid, title, summary, content)
			VALUES (new.rowid, new.title, new.summary, new.content);
		END;`,
		`CREATE TRIGGER IF NOT EXISTS feed_articles_fts_delete AFTER DELETE ON feed_articles BEGIN
			INSERT INTO feed_articles_fts(feed_articles_fts, rowid, title, summary, content)
			VALUES ('delete', old.rowid, old.title, old.summary, old.content);
		END;`,
		`CREATE TRIGGER IF NOT EXISTS feed_articles_fts_update AFTER UPDATE ON feed_articles BEGIN
			INSERT INTO feed_articles_fts(feed_articles_fts, rowid, title, summary, content)
			VALUES ('delete', old.rowid, old.title, old.summary, old.content);
			INSERT INTO feed_articles_fts(rowid, title, summary, content)
			VALUES (new.rowid, new.title, new.summary, new.content);
		END;`,
	}
	for _, t := range triggers {
		if _, err := db.Exec(t); err != nil {
			return fmt.Errorf("failed to create FTS trigger: %w", err)
		}
	}

	return nil
}

// RebuildFTS rebuilds the FTS5 index from the feed_articles table.
func RebuildFTS(db *sqlx.DB) error {
	_, err := db.Exec(`INSERT INTO feed_articles_fts(feed_articles_fts) VALUES ('rebuild')`)
	return err
}

// SearchArticles searches articles via FTS5 with scope support.
// Falls back to LIKE queries when FTS5 is unavailable (macOS sqlite3).
// scope: "all", "starred", or a sourceID for single-feed search.
func SearchArticles(db *sqlx.DB, query string, scope string, limit int) ([]FeedArticle, error) {
	if limit <= 0 || limit > 200 {
		limit = 100
	}

	// Try FTS5 first
	articles, err := searchFTS5(db, query, scope, limit)
	if err == nil {
		return articles, nil
	}

	// Fall back to LIKE queries
	log.Printf("FTS5 search failed, using LIKE fallback: %v", err)
	return searchLike(db, query, scope, limit)
}

// sanitizeFTSQuery prepares a user query for FTS5 matching.
// Each word gets a trailing * for prefix matching, and the whole string
// is wrapped in double quotes after escaping any that appear in input.
func sanitizeFTSQuery(q string) string {
	q = strings.TrimSpace(q)
	if q == "" {
		return ""
	}
	// Remove special FTS5 characters
	q = strings.ReplaceAll(q, `"`, `""`)
	// Split into words, add prefix operator
	words := strings.Fields(q)
	for i, w := range words {
		// Escape characters special to FTS5
		w = strings.NewReplacer(
			"*", "",
			"(", "",
			")", "",
			"AND", "",
			"OR", "",
			"NOT", "",
			"NEAR", "",
		).Replace(strings.ToUpper(w))
		if len(w) > 0 {
			words[i] = w + "*"
		}
	}
	return `"` + strings.Join(words, " ") + `"`
}

// searchFTS5 attempts a full-text search using the FTS5 index.
func searchFTS5(db *sqlx.DB, query string, scope string, limit int) ([]FeedArticle, error) {
	terms := sanitizeFTSQuery(query)
	if terms == "" {
		return []FeedArticle{}, nil
	}

	var (
		rows *sql.Rows
		err  error
	)

	switch {
	case scope == "starred":
		rows, err = db.Query(
			fmt.Sprintf(
				`SELECT %s FROM feed_articles
				WHERE rowid IN (SELECT rowid FROM feed_articles_fts WHERE feed_articles_fts MATCH ?)
				AND is_starred = 1
				ORDER BY COALESCE(pub_ts, 0) DESC LIMIT ?`,
				feedArticleCols,
			), terms, limit,
		)
	case scope != "" && scope != "all":
		rows, err = db.Query(
			fmt.Sprintf(
				`SELECT %s FROM feed_articles
				WHERE rowid IN (SELECT rowid FROM feed_articles_fts WHERE feed_articles_fts MATCH ?)
				AND source_id = ?
				ORDER BY COALESCE(pub_ts, 0) DESC LIMIT ?`,
				feedArticleCols,
			), terms, scope, limit,
		)
	default:
		rows, err = db.Query(
			fmt.Sprintf(
				`SELECT %s FROM feed_articles
				WHERE rowid IN (SELECT rowid FROM feed_articles_fts WHERE feed_articles_fts MATCH ?)
				ORDER BY COALESCE(pub_ts, 0) DESC LIMIT ?`,
				feedArticleCols,
			), terms, limit,
		)
	}
	if err != nil {
		return nil, err
	}

	return scanArticles(rows)
}

// searchLike performs a LIKE-based search as fallback when FTS5 is unavailable.
func searchLike(db *sqlx.DB, query string, scope string, limit int) ([]FeedArticle, error) {
	// Sanitize for LIKE: escape % and _
	q := strings.TrimSpace(query)
	if q == "" {
		return []FeedArticle{}, nil
	}
	likePattern := "%" + strings.NewReplacer("%", "\\%", "_", "\\_").Replace(q) + "%"

	var (
		rows *sql.Rows
		err  error
	)

	baseSQL := fmt.Sprintf(
		`SELECT %s FROM feed_articles WHERE (title LIKE ? ESCAPE '\\' OR summary LIKE ? ESCAPE '\\' OR content LIKE ? ESCAPE '\\')`,
		feedArticleCols,
	)

	switch {
	case scope == "starred":
		rows, err = db.Query(
			baseSQL+" AND is_starred = 1 ORDER BY COALESCE(pub_ts, 0) DESC LIMIT ?",
			likePattern, likePattern, likePattern, limit,
		)
	case scope != "" && scope != "all":
		rows, err = db.Query(
			baseSQL+" AND source_id = ? ORDER BY COALESCE(pub_ts, 0) DESC LIMIT ?",
			likePattern, likePattern, likePattern, scope, limit,
		)
	default:
		rows, err = db.Query(
			baseSQL+" ORDER BY COALESCE(pub_ts, 0) DESC LIMIT ?",
			likePattern, likePattern, likePattern, limit,
		)
	}
	if err != nil {
		return nil, fmt.Errorf("LIKE search failed: %w", err)
	}

	return scanArticles(rows)
}

// ─── Search Handler ──────────────────────────────────────────────────

// SearchArticlesHandler is the HTTP handler for full-text search.
func (h *Handler) SearchArticlesHandler(c *gin.Context) {
	query := strings.TrimSpace(c.Query("q"))
	if query == "" {
		c.JSON(400, gin.H{"error": "q parameter is required"})
		return
	}

	scope := c.Query("scope") // "all", "starred", or sourceID
	articles, err := SearchArticles(h.db, query, scope, 100)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	c.JSON(200, articles)
}
