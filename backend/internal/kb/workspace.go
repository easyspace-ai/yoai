package kb

import (
	"os"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
)

// WorkspaceHandler handles workspace (local directory) API requests.
type WorkspaceHandler struct {
	workspacePath string
}

// NewWorkspaceHandler creates a new workspace handler.
func NewWorkspaceHandler() *WorkspaceHandler {
	return &WorkspaceHandler{}
}

// FileTreeNode represents a node in the file tree.
type FileTreeNode struct {
	Name     string          `json:"name"`
	Path     string          `json:"path"`
	IsDir    bool            `json:"isDir"`
	Size     int64           `json:"size,omitempty"`
	Children []*FileTreeNode `json:"children,omitempty"`
}

// OpenWorkspace sets the workspace directory.
func (h *WorkspaceHandler) OpenWorkspace(c *gin.Context) {
	var input struct {
		Path string `json:"path"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	info, err := os.Stat(input.Path)
	if err != nil || !info.IsDir() {
		c.JSON(400, gin.H{"error": "directory not found or not a directory"})
		return
	}

	absPath, _ := filepath.Abs(input.Path)
	h.workspacePath = absPath

	c.JSON(200, gin.H{"path": absPath, "status": "ok"})
}

// GetWorkspace returns current workspace info.
func (h *WorkspaceHandler) GetWorkspace(c *gin.Context) {
	if h.workspacePath == "" {
		c.JSON(200, gin.H{"path": "", "open": false})
		return
	}
	name := filepath.Base(h.workspacePath)
	c.JSON(200, gin.H{"path": h.workspacePath, "name": name, "open": true})
}

// GetTree returns the file tree for a given path.
func (h *WorkspaceHandler) GetTree(c *gin.Context) {
	if h.workspacePath == "" {
		c.JSON(200, []*FileTreeNode{})
		return
	}

	relPath := c.Query("path")
	fullPath := filepath.Join(h.workspacePath, relPath)

	// Security: prevent path traversal
	if !strings.HasPrefix(filepath.Clean(fullPath), filepath.Clean(h.workspacePath)) {
		c.JSON(400, gin.H{"error": "invalid path"})
		return
	}

	entries, err := os.ReadDir(fullPath)
	if err != nil {
		c.JSON(404, gin.H{"error": err.Error()})
		return
	}

	var nodes []*FileTreeNode
	for _, e := range entries {
		name := e.Name()
		// Skip hidden files/dirs
		if strings.HasPrefix(name, ".") {
			continue
		}
		childPath := filepath.Join(relPath, name)
		node := &FileTreeNode{
			Name:  name,
			Path:  childPath,
			IsDir: e.IsDir(),
		}
		if !e.IsDir() {
			if info, err := e.Info(); err == nil {
				node.Size = info.Size()
			}
		}
		nodes = append(nodes, node)
	}

	if nodes == nil {
		nodes = []*FileTreeNode{}
	}

	c.JSON(200, nodes)
}

// GetFile returns file content.
func (h *WorkspaceHandler) GetFile(c *gin.Context) {
	if h.workspacePath == "" {
		c.JSON(400, gin.H{"error": "no workspace open"})
		return
	}

	relPath := c.Query("path")
	fullPath := filepath.Join(h.workspacePath, relPath)

	if !strings.HasPrefix(filepath.Clean(fullPath), filepath.Clean(h.workspacePath)) {
		c.JSON(400, gin.H{"error": "invalid path"})
		return
	}

	content, err := os.ReadFile(fullPath)
	if err != nil {
		c.JSON(404, gin.H{"error": err.Error()})
		return
	}

	c.JSON(200, gin.H{"content": string(content), "path": relPath})
}

// SaveFile saves file content.
func (h *WorkspaceHandler) SaveFile(c *gin.Context) {
	if h.workspacePath == "" {
		c.JSON(400, gin.H{"error": "no workspace open"})
		return
	}

	relPath := c.Query("path")
	fullPath := filepath.Join(h.workspacePath, relPath)

	if !strings.HasPrefix(filepath.Clean(fullPath), filepath.Clean(h.workspacePath)) {
		c.JSON(400, gin.H{"error": "invalid path"})
		return
	}

	var input struct {
		Content string `json:"content"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	dir := filepath.Dir(fullPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	if err := os.WriteFile(fullPath, []byte(input.Content), 0644); err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	c.JSON(200, gin.H{"status": "ok"})
}

// DeleteFile deletes a file or directory.
func (h *WorkspaceHandler) DeleteFile(c *gin.Context) {
	if h.workspacePath == "" {
		c.JSON(400, gin.H{"error": "no workspace open"})
		return
	}

	relPath := c.Query("path")
	fullPath := filepath.Join(h.workspacePath, relPath)

	if !strings.HasPrefix(filepath.Clean(fullPath), filepath.Clean(h.workspacePath)) {
		c.JSON(400, gin.H{"error": "invalid path"})
		return
	}

	if err := os.RemoveAll(fullPath); err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	c.JSON(200, gin.H{"status": "ok"})
}

// CreateFile creates a new file.
func (h *WorkspaceHandler) CreateFile(c *gin.Context) {
	if h.workspacePath == "" {
		c.JSON(400, gin.H{"error": "no workspace open"})
		return
	}

	relPath := c.Query("path")
	fullPath := filepath.Join(h.workspacePath, relPath)

	if !strings.HasPrefix(filepath.Clean(fullPath), filepath.Clean(h.workspacePath)) {
		c.JSON(400, gin.H{"error": "invalid path"})
		return
	}

	dir := filepath.Dir(fullPath)
	if err := os.MkdirAll(dir, 0755); err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	f, err := os.OpenFile(fullPath, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0644)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	f.Close()

	c.JSON(200, gin.H{"status": "ok", "path": relPath})
}

// Search searches files by name in the workspace.
func (h *WorkspaceHandler) Search(c *gin.Context) {
	if h.workspacePath == "" {
		c.JSON(200, []string{})
		return
	}

	q := c.Query("q")
	if q == "" {
		c.JSON(200, []string{})
		return
	}

	var results []string
	lowerQ := strings.ToLower(q)
	filepath.Walk(h.workspacePath, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return nil
		}
		name := info.Name()
		if strings.HasPrefix(name, ".") {
			if info.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}
		rel, _ := filepath.Rel(h.workspacePath, path)
		if strings.Contains(strings.ToLower(rel), lowerQ) {
			results = append(results, rel)
		}
		return nil
	})

	if results == nil {
		results = []string{}
	}
	if len(results) > 50 {
		results = results[:50]
	}
	c.JSON(200, results)
}

// RenameFile renames/moves a file or directory.
func (h *WorkspaceHandler) RenameFile(c *gin.Context) {
	if h.workspacePath == "" {
		c.JSON(400, gin.H{"error": "no workspace open"})
		return
	}

	var input struct {
		OldPath string `json:"oldPath"`
		NewPath string `json:"newPath"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	oldFull := filepath.Join(h.workspacePath, input.OldPath)
	newFull := filepath.Join(h.workspacePath, input.NewPath)

	// Security: prevent path traversal
	wc := filepath.Clean(h.workspacePath)
	if !strings.HasPrefix(filepath.Clean(oldFull), wc) || !strings.HasPrefix(filepath.Clean(newFull), wc) {
		c.JSON(400, gin.H{"error": "invalid path"})
		return
	}

	// Create parent directory for new path
	if err := os.MkdirAll(filepath.Dir(newFull), 0755); err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	if err := os.Rename(oldFull, newFull); err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	c.JSON(200, gin.H{"status": "ok"})
}
