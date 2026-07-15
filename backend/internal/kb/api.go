package kb

import (
	"os"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/jmoiron/sqlx"
)

// Handler handles knowledge base API requests.
type Handler struct {
	db        *sqlx.DB
	vaultsDir string
}

// NewHandler creates a new KB handler.
func NewHandler(db *sqlx.DB, vaultsDir string) *Handler {
	return &Handler{db: db, vaultsDir: vaultsDir}
}

// Vault represents a knowledge base vault.
type Vault struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Path      string `json:"path"`
	CreatedAt string `json:"createdAt"`
	UpdatedAt string `json:"updatedAt"`
}

// FileInfo represents a file entry in the vault.
type FileInfo struct {
	Path     string `json:"path"`
	Name     string `json:"name"`
	IsDir    bool   `json:"isDir"`
	Size     int64  `json:"size"`
	Modified string `json:"modified"`
}

// ListVaults returns all vaults.
func (h *Handler) ListVaults(c *gin.Context) {
	rows, err := h.db.Query("SELECT id, name, path, created_at, updated_at FROM vaults ORDER BY created_at DESC")
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var vaults []Vault
	for rows.Next() {
		var v Vault
		if err := rows.Scan(&v.ID, &v.Name, &v.Path, &v.CreatedAt, &v.UpdatedAt); err != nil {
			c.JSON(500, gin.H{"error": err.Error()})
			return
		}
		vaults = append(vaults, v)
	}
	if vaults == nil {
		vaults = []Vault{}
	}

	c.JSON(200, vaults)
}

// CreateVault creates a new vault.
func (h *Handler) CreateVault(c *gin.Context) {
	var input struct {
		Name string `json:"name"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	id := uuid.New().String()
	vaultPath := filepath.Join(h.vaultsDir, id)

	if err := os.MkdirAll(vaultPath, 0755); err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	_, err := h.db.Exec(
		"INSERT INTO vaults (id, name, path) VALUES (?, ?, ?)",
		id, input.Name, vaultPath,
	)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	vault := Vault{ID: id, Name: input.Name, Path: vaultPath}
	c.JSON(200, vault)
}

// ListFiles returns files in a vault directory.
func (h *Handler) ListFiles(c *gin.Context) {
	vaultID := c.Param("vaultID")
	filePath := c.Param("filePath")

	var vaultPath string
	err := h.db.QueryRow("SELECT path FROM vaults WHERE id = ?", vaultID).Scan(&vaultPath)
	if err != nil {
		c.JSON(404, gin.H{"error": "vault not found"})
		return
	}

	fullPath := filepath.Join(vaultPath, filePath)
	if !strings.HasPrefix(fullPath, vaultPath) {
		c.JSON(400, gin.H{"error": "invalid path"})
		return
	}

	entries, err := os.ReadDir(fullPath)
	if err != nil {
		c.JSON(404, gin.H{"error": err.Error()})
		return
	}

	var files []FileInfo
	for _, e := range entries {
		info, _ := e.Info()
		fi := FileInfo{
			Path:  filepath.Join(filePath, e.Name()),
			Name:  e.Name(),
			IsDir: e.IsDir(),
		}
		if info != nil {
			fi.Size = info.Size()
			fi.Modified = info.ModTime().Format("2006-01-02T15:04:05Z")
		}
		files = append(files, fi)
	}

	if files == nil {
		files = []FileInfo{}
	}

	c.JSON(200, files)
}

// GetFile returns file content.
func (h *Handler) GetFile(c *gin.Context) {
	vaultID := c.Param("vaultID")
	filePath := c.Param("filePath")

	var vaultPath string
	err := h.db.QueryRow("SELECT path FROM vaults WHERE id = ?", vaultID).Scan(&vaultPath)
	if err != nil {
		c.JSON(404, gin.H{"error": "vault not found"})
		return
	}

	fullPath := filepath.Join(vaultPath, filePath)
	if !strings.HasPrefix(fullPath, vaultPath) {
		c.JSON(400, gin.H{"error": "invalid path"})
		return
	}

	content, err := os.ReadFile(fullPath)
	if err != nil {
		c.JSON(404, gin.H{"error": err.Error()})
		return
	}

	c.JSON(200, gin.H{"content": string(content), "path": filePath})
}

// SaveFile saves file content.
func (h *Handler) SaveFile(c *gin.Context) {
	vaultID := c.Param("vaultID")
	filePath := c.Param("filePath")

	var vaultPath string
	err := h.db.QueryRow("SELECT path FROM vaults WHERE id = ?", vaultID).Scan(&vaultPath)
	if err != nil {
		c.JSON(404, gin.H{"error": "vault not found"})
		return
	}

	fullPath := filepath.Join(vaultPath, filePath)
	if !strings.HasPrefix(fullPath, vaultPath) {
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

// DeleteFile deletes a file.
func (h *Handler) DeleteFile(c *gin.Context) {
	vaultID := c.Param("vaultID")
	filePath := c.Param("filePath")

	var vaultPath string
	err := h.db.QueryRow("SELECT path FROM vaults WHERE id = ?", vaultID).Scan(&vaultPath)
	if err != nil {
		c.JSON(404, gin.H{"error": "vault not found"})
		return
	}

	fullPath := filepath.Join(vaultPath, filePath)
	if !strings.HasPrefix(fullPath, vaultPath) {
		c.JSON(400, gin.H{"error": "invalid path"})
		return
	}

	if err := os.RemoveAll(fullPath); err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	c.JSON(200, gin.H{"status": "ok"})
}

// Search performs full-text search.
func (h *Handler) Search(c *gin.Context) {
	q := c.Query("q")
	if q == "" {
		c.JSON(200, []interface{}{})
		return
	}

	// Simple file name search for now
	c.JSON(200, gin.H{"query": q, "note": "FTS search to be implemented"})
}
