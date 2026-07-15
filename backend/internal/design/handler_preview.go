package design

import (
	"bytes"
	"fmt"
	"io"
	"net/http"
	"net/http/httputil"
	"net/url"
	"regexp"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/leven/workbench/internal/design/previewdata"
)

// PreviewBasePath returns the Vite base path for a project's preview proxy.
func PreviewBasePath(projectID string) string {
	return fmt.Sprintf("/api/design/projects/%s/preview/", projectID)
}

// previewProxy forwards requests to the project's Vite dev server, injecting
// visual-edit bridge and inspector scripts into HTML responses.
func (h *Handler) previewProxy(c *gin.Context) {
	project, err := h.svc.GetProject(c.Request.Context(), c.Query(workspaceKey), c.Param("id"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "project not found"})
		return
	}

	ds := h.svc.DevManager().Get(project.ID)
	if ds == nil || !ds.Running {
		c.JSON(http.StatusServiceUnavailable, gin.H{
			"error":   "dev server not running",
			"hint":    fmt.Sprintf("POST /api/design/projects/%s/dev-server/restart?workspace_id=%s", project.ID, project.WorkspaceID),
			"message": "Start or restart the Vite dev server for this project.",
		})
		return
	}

	subPath := c.Param("path")
	// targetPath is the path relative to the Vite dev server root.
	// Strip the API prefix so Vite receives e.g. / or /src/main.tsx
	targetPath := "/"
	if subPath != "" && subPath != "/" {
		if !strings.HasPrefix(subPath, "/") {
			subPath = "/" + subPath
		}
		targetPath = subPath
	}

	target, err := url.Parse(ds.URL)
	if err != nil || target.Host == "" {
		c.JSON(http.StatusServiceUnavailable, gin.H{
			"error":   "dev server URL is invalid",
			"message": "Restart the Vite dev server for this project.",
		})
		return
	}

	// Build the base href for resource resolution through the proxy.
	baseHref := strings.TrimSuffix(PreviewBasePath(project.ID), "/")

	proxy := &httputil.ReverseProxy{}
	proxy.Rewrite = func(req *httputil.ProxyRequest) {
		req.SetURL(target)
		req.Out.URL.Path = targetPath
		if c.Request.URL.RawQuery != "" {
			req.Out.URL.RawQuery = c.Request.URL.RawQuery
		}
	}
	proxy.ModifyResponse = func(resp *http.Response) error {
		rewritePreviewLocation(resp, ds.URL, project.ID)
		return injectPreviewScripts(resp, baseHref)
	}

	defer func() {
		if r := recover(); r != nil && r != http.ErrAbortHandler {
			panic(r)
		}
	}()
	proxy.ServeHTTP(c.Writer, c.Request)
}

func rewritePreviewLocation(resp *http.Response, devServerURL, projectID string) {
	loc := resp.Header.Get("Location")
	if loc == "" {
		return
	}
	loc = strings.TrimPrefix(loc, devServerURL)
	if loc == "" {
		loc = "/"
	}
	base := strings.TrimSuffix(PreviewBasePath(projectID), "/")
	if !strings.HasPrefix(loc, base) {
		loc = base + loc
	}
	resp.Header.Set("Location", loc)
}

// absURLPattern matches src="..." or href="..." path-absolute URLs.
// Path-absolute URLs (starting with / but not //) bypass <base>, so they
// must be explicitly rewritten to route through the preview proxy.
var absURLPattern = regexp.MustCompile(`((?:src|href)\s*=\s*["'])(/[^/][^"']*)(["'])`)

func injectPreviewScripts(resp *http.Response, baseHref string) error {
	ct := resp.Header.Get("Content-Type")
	if !strings.Contains(ct, "text/html") {
		return nil
	}
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return err
	}
	_ = resp.Body.Close()

	html := string(body)
	lower := strings.ToLower(html)

	// Insert <base> tag — handles relative URLs (./foo, foo, #hash).
	baseTag := fmt.Sprintf("<base href=\"%s/\" data-luckable-root>", baseHref)
	if headIdx := strings.Index(lower, "<head>"); headIdx >= 0 {
		html = html[:headIdx+len("<head>")] + baseTag + html[headIdx+len("<head>"):]
	} else if headIdx := strings.Index(lower, "<head "); headIdx >= 0 {
		closeIdx := strings.Index(html[headIdx:], ">")
		if closeIdx >= 0 {
			html = html[:headIdx+closeIdx+1] + baseTag + html[headIdx+closeIdx+1:]
		}
	} else if htmlIdx := strings.Index(lower, "<html"); htmlIdx >= 0 {
		closeIdx := strings.Index(html[htmlIdx:], ">")
		if closeIdx >= 0 {
			html = html[:htmlIdx+closeIdx+1] + baseTag + html[htmlIdx+closeIdx+1:]
		}
	} else {
		html = baseTag + html
	}

	// Rewrite path-absolute URLs (e.g. /src/main.tsx, /@vite/client) to
	// include the proxy base path. <base> does NOT affect these URLs.
	html = rewriteAbsoluteURLs(html, baseHref)

	html = previewdata.InjectPreviewScripts(html)
	resp.Body = io.NopCloser(bytes.NewReader([]byte(html)))
	resp.ContentLength = int64(len(html))
	resp.Header.Set("Content-Length", fmt.Sprintf("%d", len(html)))
	return nil
}

// rewriteAbsoluteURLs rewrites path-absolute src/href URLs to include the
// proxy base path. For example, /src/main.tsx becomes /api/design/projects/ID/preview/src/main.tsx.
// Skips URLs that already start with the base path and protocol-relative URLs (//...).
func rewriteAbsoluteURLs(html, basePath string) string {
	basePath = strings.TrimSuffix(basePath, "/")
	return absURLPattern.ReplaceAllStringFunc(html, func(match string) string {
		parts := absURLPattern.FindStringSubmatch(match)
		if len(parts) != 4 {
			return match
		}
		prefix, url, suffix := parts[1], parts[2], parts[3]
		// Don't double-prefix URLs that already contain the base path.
		if strings.HasPrefix(url, basePath) {
			return match
		}
		return prefix + basePath + url + suffix
	})
}
