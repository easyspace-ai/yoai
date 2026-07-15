// Package design provides HTTP handlers for the Design Workspace feature.
package design

import (
	"net/http"

	"github.com/gin-gonic/gin"

	designmodels "github.com/leven/workbench/internal/design/models"
	"github.com/leven/workbench/internal/design/service"
)

// Handler groups design HTTP endpoints.
type Handler struct {
	svc *service.Service
}

// NewHandler creates a design handler.
func NewHandler(svc *service.Service) *Handler {
	return &Handler{svc: svc}
}

// workspaceKey is the query parameter name for workspace scoping.
const workspaceKey = "workspace_id"

// ListTemplates returns all built-in scaffold templates.
func (h *Handler) ListTemplates(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"templates": h.svc.ListTemplates()})
}

// ListProjects returns design projects for a workspace.
func (h *Handler) ListProjects(c *gin.Context) {
	wsID := c.Query(workspaceKey)
	if wsID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "workspace_id query parameter is required"})
		return
	}
	projects, err := h.svc.ListProjects(c.Request.Context(), wsID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"projects": projects})
}

// GetProject returns a single design project.
func (h *Handler) GetProject(c *gin.Context) {
	wsID := c.Query(workspaceKey)
	if wsID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "workspace_id query parameter is required"})
		return
	}
	project, err := h.svc.GetProject(c.Request.Context(), wsID, c.Param("id"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, project)
}

type createProjectRequest struct {
	WorkspaceID string `json:"workspace_id" binding:"required"`
	Name        string `json:"name"`
	TemplateID  string `json:"template"`
	Kind        string `json:"kind"`
	Prompt      string `json:"prompt"`
}

// CreateProject scaffolds and starts a new design project.
func (h *Handler) CreateProject(c *gin.Context) {
	var req createProjectRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	project, err := h.svc.CreateProject(c.Request.Context(), service.CreateProjectRequest{
		WorkspaceID: req.WorkspaceID,
		Name:        req.Name,
		TemplateID:  req.TemplateID,
		Kind:        designmodels.ProjectKind(req.Kind),
		Prompt:      req.Prompt,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, project)
}

// DeleteProject removes a design project and stops its dev server.
func (h *Handler) DeleteProject(c *gin.Context) {
	wsID := c.Query(workspaceKey)
	if wsID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "workspace_id query parameter is required"})
		return
	}
	if err := h.svc.DeleteProject(c.Request.Context(), wsID, c.Param("id")); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "deleted"})
}

// ListProjectFiles returns all files in a project.
func (h *Handler) ListProjectFiles(c *gin.Context) {
	wsID := c.Query(workspaceKey)
	if wsID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "workspace_id query parameter is required"})
		return
	}
	files, err := h.svc.ListProjectFiles(c.Request.Context(), wsID, c.Param("id"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"files": files})
}

// ReadProjectFile reads a file from a design project.
func (h *Handler) ReadProjectFile(c *gin.Context) {
	wsID := c.Query(workspaceKey)
	if wsID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "workspace_id query parameter is required"})
		return
	}
	content, err := h.svc.ReadProjectFile(c.Request.Context(), wsID, c.Param("id"), c.Param("filepath"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"content": content, "path": c.Param("filepath")})
}

type writeFileRequest struct {
	Content string `json:"content" binding:"required"`
}

// WriteProjectFile writes content to a file in a design project.
func (h *Handler) WriteProjectFile(c *gin.Context) {
	wsID := c.Query(workspaceKey)
	if wsID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "workspace_id query parameter is required"})
		return
	}
	var req writeFileRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := h.svc.WriteProjectFile(c.Request.Context(), wsID, c.Param("id"), c.Param("filepath"), req.Content); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "saved"})
}

// DevServerStatus returns the live dev server state for a project.
func (h *Handler) DevServerStatus(c *gin.Context) {
	status := h.svc.DevServerStatus(c.Param("id"))
	c.JSON(http.StatusOK, status)
}

// StartDevServer starts the Vite dev server for a project.
func (h *Handler) StartDevServer(c *gin.Context) {
	wsID := c.Query(workspaceKey)
	if wsID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "workspace_id query parameter is required"})
		return
	}
	ds, err := h.svc.StartDevServer(c.Request.Context(), wsID, c.Param("id"))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"running": ds.Running,
		"port":    ds.Port,
		"url":     ds.URL,
	})
}

// StopDevServer stops the Vite dev server for a project.
func (h *Handler) StopDevServer(c *gin.Context) {
	wsID := c.Query(workspaceKey)
	if wsID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "workspace_id query parameter is required"})
		return
	}
	if err := h.svc.StopDevServer(c.Request.Context(), wsID, c.Param("id")); err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "stopped"})
}

// RestartDevServer restarts the Vite dev server for a project.
func (h *Handler) RestartDevServer(c *gin.Context) {
	wsID := c.Query(workspaceKey)
	if wsID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "workspace_id query parameter is required"})
		return
	}
	if err := h.svc.RestartDevServer(c.Request.Context(), wsID, c.Param("id")); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	// Fetch updated status after restart
	status := h.svc.DevServerStatus(c.Param("id"))
	c.JSON(http.StatusOK, gin.H{
		"status": "restarted",
		"port":   status.Port,
	})
}

// RegisterRoutes registers all design API routes under the given router group.
func (h *Handler) RegisterRoutes(r *gin.RouterGroup) {
	r.GET("/templates", h.ListTemplates)
	r.GET("/projects", h.ListProjects)
	r.POST("/projects", h.CreateProject)
	r.GET("/projects/:id", h.GetProject)
	r.DELETE("/projects/:id", h.DeleteProject)

	// Project files
	r.GET("/projects/:id/files", h.ListProjectFiles)
	r.GET("/projects/:id/files/*filepath", h.ReadProjectFile)
	r.PUT("/projects/:id/files/*filepath", h.WriteProjectFile)

	// Dev server management
	r.GET("/projects/:id/dev-server", h.DevServerStatus)
	r.POST("/projects/:id/dev-server/start", h.StartDevServer)
	r.POST("/projects/:id/dev-server/stop", h.StopDevServer)
	r.POST("/projects/:id/dev-server/restart", h.RestartDevServer)

	// Visual editing
	r.POST("/projects/:id/visual-edit/direct-save", h.DirectSave)
	r.POST("/projects/:id/visual-edit/enable-source-mapping", h.EnableSourceMapping)

	// Preview proxy (injects visual-edit bridge + inspector scripts)
	r.GET("/projects/:id/preview/*path", h.previewProxy)

	// Data panel
	h.registerDataRoutes(r)
	h.registerDashboardRoutes(r)
	h.registerJobRoutes(r)
}
