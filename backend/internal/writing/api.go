package writing

import (
	"github.com/gin-gonic/gin"
	"github.com/jmoiron/sqlx"
)

// Handler handles AI writing API requests.
type Handler struct {
	db *sqlx.DB
}

// NewHandler creates a new writing handler.
func NewHandler(db *sqlx.DB) *Handler {
	return &Handler{db: db}
}

// WritingTemplate represents a writing prompt template.
type WritingTemplate struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Prompt      string `json:"prompt"`
}

// Document represents an AI-assisted document.
type Document struct {
	ID         string `json:"id"`
	Title      string `json:"title"`
	Content    string `json:"content"`
	Outline    string `json:"outline"`
	TemplateID string `json:"templateId"`
	CreatedAt  string `json:"createdAt"`
	UpdatedAt  string `json:"updatedAt"`
}

// ListTemplates returns all writing templates.
func (h *Handler) ListTemplates(c *gin.Context) {
	rows, err := h.db.Query("SELECT id, name, description, prompt FROM writing_templates ORDER BY name")
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var templates []WritingTemplate
	for rows.Next() {
		var t WritingTemplate
		if err := rows.Scan(&t.ID, &t.Name, &t.Description, &t.Prompt); err != nil {
			c.JSON(500, gin.H{"error": err.Error()})
			return
		}
		templates = append(templates, t)
	}
	if templates == nil {
		templates = []WritingTemplate{}
	}

	c.JSON(200, templates)
}

// Generate triggers AI content generation.
func (h *Handler) Generate(c *gin.Context) {
	var input struct {
		TemplateID string `json:"templateId"`
		Prompt     string `json:"prompt"`
		Context    string `json:"context"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	// AI generation will be implemented via the Craft agent SDK
	// For now, return a placeholder response
	c.JSON(200, gin.H{
		"message": "AI generation endpoint ready. Connect to Craft agent SDK for content generation.",
	})
}

// ListDocuments returns all documents.
func (h *Handler) ListDocuments(c *gin.Context) {
	rows, err := h.db.Query("SELECT id, title, content, outline, template_id, created_at, updated_at FROM documents ORDER BY updated_at DESC")
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var docs []Document
	for rows.Next() {
		var d Document
		if err := rows.Scan(&d.ID, &d.Title, &d.Content, &d.Outline, &d.TemplateID, &d.CreatedAt, &d.UpdatedAt); err != nil {
			c.JSON(500, gin.H{"error": err.Error()})
			return
		}
		docs = append(docs, d)
	}
	if docs == nil {
		docs = []Document{}
	}

	c.JSON(200, docs)
}

// GetDocument returns a single document.
func (h *Handler) GetDocument(c *gin.Context) {
	docID := c.Param("docID")

	var d Document
	err := h.db.QueryRow(
		"SELECT id, title, content, outline, template_id, created_at, updated_at FROM documents WHERE id = ?",
		docID,
	).Scan(&d.ID, &d.Title, &d.Content, &d.Outline, &d.TemplateID, &d.CreatedAt, &d.UpdatedAt)
	if err != nil {
		c.JSON(404, gin.H{"error": "document not found"})
		return
	}

	c.JSON(200, d)
}

// SaveDocument saves or updates a document.
func (h *Handler) SaveDocument(c *gin.Context) {
	docID := c.Param("docID")

	var input struct {
		Title      string `json:"title"`
		Content    string `json:"content"`
		Outline    string `json:"outline"`
		TemplateID string `json:"templateId"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	// Upsert
	_, err := h.db.Exec(`
		INSERT INTO documents (id, title, content, outline, template_id, updated_at)
		VALUES (?, ?, ?, ?, ?, datetime('now'))
		ON CONFLICT(id) DO UPDATE SET
			title = excluded.title,
			content = excluded.content,
			outline = excluded.outline,
			template_id = excluded.template_id,
			updated_at = datetime('now')
	`, docID, input.Title, input.Content, input.Outline, input.TemplateID)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	c.JSON(200, gin.H{"status": "ok"})
}
