package design

import (
	"encoding/json"
	"net/http"
	"os"

	"github.com/gin-gonic/gin"
	"github.com/leven/workbench/internal/design/dashboard"
)

func (h *Handler) registerDashboardRoutes(router *gin.RouterGroup) {
	router.GET("/projects/:id/dashboards", h.listDashboards)
	router.GET("/projects/:id/dashboards/:name", h.getDashboard)
	router.PUT("/projects/:id/dashboards/:name", h.putDashboard)
}

func (h *Handler) dashboardStore() *dashboard.Store {
	return dashboard.NewStore(h.svc.ProjectBase())
}

func (h *Handler) listDashboards(c *gin.Context) {
	wsID := c.Query(workspaceKey)
	if wsID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "workspace_id query parameter is required"})
		return
	}
	project, err := h.svc.GetProject(c.Request.Context(), wsID, c.Param("id"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "project not found"})
		return
	}
	names, err := h.dashboardStore().List(project.ProjectPath)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	if names == nil {
		names = []string{}
	}
	c.JSON(http.StatusOK, gin.H{"dashboards": names})
}

func (h *Handler) getDashboard(c *gin.Context) {
	wsID := c.Query(workspaceKey)
	if wsID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "workspace_id query parameter is required"})
		return
	}
	project, err := h.svc.GetProject(c.Request.Context(), wsID, c.Param("id"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "project not found"})
		return
	}
	spec, err := h.dashboardStore().Get(project.ProjectPath, c.Param("name"))
	if err != nil {
		if os.IsNotExist(err) {
			c.JSON(http.StatusNotFound, gin.H{"error": "dashboard not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.Data(http.StatusOK, "application/json", spec)
}

func (h *Handler) putDashboard(c *gin.Context) {
	wsID := c.Query(workspaceKey)
	if wsID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "workspace_id query parameter is required"})
		return
	}
	project, err := h.svc.GetProject(c.Request.Context(), wsID, c.Param("id"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "project not found"})
		return
	}
	raw, err := c.GetRawData()
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if !json.Valid(raw) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid JSON"})
		return
	}
	name := c.Param("name")
	if err := h.dashboardStore().Put(project.ProjectPath, name, json.RawMessage(raw)); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true, "name": name})
}
