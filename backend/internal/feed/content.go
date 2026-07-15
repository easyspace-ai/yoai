package feed

import (
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	readability "codeberg.org/readeck/go-readability/v2"
	"github.com/gin-gonic/gin"
)

const fetchContentUA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) " +
	"AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"

const fetchContentTimeout = 15 * time.Second

const maxContentBytes = 5 * 1024 * 1024 // 5MB

// renderArticleHTML renders the readability article to an HTML string.
func renderArticleHTML(a readability.Article) (string, error) {
	var buf strings.Builder
	if err := a.RenderHTML(&buf); err != nil {
		return "", fmt.Errorf("render article: %w", err)
	}
	return buf.String(), nil
}

// FetchContent extracts full article content from a URL via Readability.
func (h *Handler) FetchContent(c *gin.Context) {
	raw := c.Query("url")
	if raw == "" {
		c.JSON(400, gin.H{"error": "url required"})
		return
	}

	// Validate URL scheme
	if !isSafeURL(raw) {
		c.JSON(400, gin.H{"error": "Blocked URL", "detail": "internal/private URLs not allowed"})
		return
	}

	parsedURL, err := url.Parse(raw)
	if err != nil {
		c.JSON(400, gin.H{"error": "invalid URL"})
		return
	}

	client := &http.Client{Timeout: fetchContentTimeout}
	req, err := http.NewRequest("GET", raw, nil)
	if err != nil {
		c.JSON(400, gin.H{"error": "invalid URL"})
		return
	}
	req.Header.Set("User-Agent", fetchContentUA)

	resp, err := client.Do(req)
	if err != nil {
		c.JSON(502, gin.H{"error": "Fetch failed", "detail": err.Error()})
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		c.JSON(502, gin.H{"error": "Upstream returned " + resp.Status})
		return
	}

	// Limit reader to maxContentBytes
	limited := io.LimitReader(resp.Body, maxContentBytes)

	// Use go-readability to extract the article content.
	article, err := readability.FromReader(limited, parsedURL)
	if err != nil {
		// If readability fails (e.g. non-HTML content), fall back to returning
		// a truncated plain-text version of the raw body.
		body, readErr := io.ReadAll(limited)
		if readErr != nil {
			c.JSON(502, gin.H{"error": "Failed to read response"})
			return
		}
		text := strings.TrimSpace(string(body))
		if len(text) > 10000 {
			text = text[:10000] + "...\n[content truncated]"
		}
		c.JSON(200, gin.H{
			"content": text,
			"title":   "",
			"excerpt": "",
		})
		return
	}

	content, renderErr := renderArticleHTML(article)
	if renderErr != nil {
		c.JSON(502, gin.H{"error": renderErr.Error()})
		return
	}
	content = strings.TrimSpace(content)
	if len(content) > 500000 {
		content = content[:500000] + "\n\n[content truncated]"
	}

	c.JSON(200, gin.H{
		"title":   article.Title(),
		"content": content,
		"excerpt": strings.TrimSpace(article.Excerpt()),
		"byline":  article.Byline(),
	})
}

// ExtractContent is a non-gin version of FetchContent for use by proxy tools.
// It fetches the URL and returns the Readability-extracted content as a struct.
func (h *Handler) ExtractContent(raw string) (map[string]string, error) {
	if raw == "" {
		return nil, fmt.Errorf("url required")
	}

	if !isSafeURL(raw) {
		return nil, fmt.Errorf("blocked URL: internal/private URLs not allowed")
	}

	parsedURL, err := url.Parse(raw)
	if err != nil {
		return nil, fmt.Errorf("invalid URL: %w", err)
	}

	client := &http.Client{Timeout: fetchContentTimeout}
	req, err := http.NewRequest("GET", raw, nil)
	if err != nil {
		return nil, fmt.Errorf("invalid URL: %w", err)
	}
	req.Header.Set("User-Agent", fetchContentUA)

	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("fetch failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("upstream returned %s", resp.Status)
	}

	limited := io.LimitReader(resp.Body, maxContentBytes)

	article, err := readability.FromReader(limited, parsedURL)
	if err != nil {
		body, readErr := io.ReadAll(limited)
		if readErr != nil {
			return nil, fmt.Errorf("failed to read response: %w", readErr)
		}
		text := strings.TrimSpace(string(body))
		if len(text) > 10000 {
			text = text[:10000] + "...\n[content truncated]"
		}
		return map[string]string{
			"content": text,
			"title":   "",
		}, nil
	}

	content, renderErr := renderArticleHTML(article)
	if renderErr != nil {
		return nil, fmt.Errorf("render article: %w", renderErr)
	}
	content = strings.TrimSpace(content)
	if len(content) > 500000 {
		content = content[:500000] + "\n\n[content truncated]"
	}

	return map[string]string{
		"title":   article.Title(),
		"content": content,
		"excerpt": strings.TrimSpace(article.Excerpt()),
		"byline":  article.Byline(),
	}, nil
}

// Favicon serves a favicon for a given domain.
// Returns a simple placeholder SVG favicon.
func (h *Handler) Favicon(c *gin.Context) {
	domain := c.Query("domain")
	if domain == "" {
		c.JSON(400, gin.H{"error": "domain required"})
		return
	}

	// Serve a simple placeholder globe SVG
	svg := `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`

	c.Header("Cache-Control", "public, max-age=86400")
	c.Header("Content-Type", "image/svg+xml")
	c.String(200, svg)
}

// isSafeURL performs basic SSRF protection: blocks localhost/private IPs.
func isSafeURL(raw string) bool {
	if raw == "" {
		return false
	}
	// Block common internal schemes
	for _, blocked := range []string{
		"http://localhost", "https://localhost",
		"http://127.", "https://127.",
		"http://10.", "https://10.",
		"http://172.16.", "https://172.16.",
		"http://192.168.", "https://192.168.",
		"http://0.0.0.0", "https://0.0.0.0",
		"http://[::1]", "https://[::1]",
		"file://", "ftp://",
	} {
		if len(raw) >= len(blocked) && raw[:len(blocked)] == blocked {
			return false
		}
	}
	return true
}
