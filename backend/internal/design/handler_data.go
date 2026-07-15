package design

import (
	"context"
	"database/sql"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/leven/workbench/internal/design/datastore"
	"github.com/leven/workbench/internal/design/projectdata"
)

func (h *Handler) registerDataRoutes(router *gin.RouterGroup) {
	router.GET("/projects/:id/data/schema", h.dataSchema)
	router.POST("/projects/:id/data/query", h.dataQuery)
	router.GET("/projects/:id/data/migrations", h.dataMigrations)
}

func openProjectDB(projectPath string) (*sql.DB, error) {
	if err := projectdata.EnsureProjectData(projectPath); err != nil {
		return nil, err
	}
	return projectdata.OpenProjectDB(projectPath)
}

func (h *Handler) dataSchema(c *gin.Context) {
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
	db, err := openProjectDB(project.ProjectPath)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer func() { _ = db.Close() }()
	schema, err := datastore.IntrospectSchema(c.Request.Context(), db)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, schema)
}

func (h *Handler) dataQuery(c *gin.Context) {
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
	var req struct {
		SQL string `json:"sql"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	db, err := openProjectDB(project.ProjectPath)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer func() { _ = db.Close() }()
	result, err := datastore.RunQuery(c.Request.Context(), db, datastore.QueryOptions{SQL: req.SQL})
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, result)
}

func (h *Handler) dataMigrations(c *gin.Context) {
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
	db, err := openProjectDB(project.ProjectPath)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	defer func() { _ = db.Close() }()
	rows, err := listAppliedMigrations(c.Request.Context(), db)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"migrations": rows})
}

func listAppliedMigrations(ctx context.Context, db *sql.DB) ([]map[string]string, error) {
	result, err := db.QueryContext(ctx, `SELECT migration_id, sql_hash FROM _luckable_migrations ORDER BY migration_id`)
	if err != nil {
		return []map[string]string{}, nil
	}
	defer func() { _ = result.Close() }()
	var out []map[string]string
	for result.Next() {
		var id, hash string
		if err := result.Scan(&id, &hash); err != nil {
			return nil, err
		}
		out = append(out, map[string]string{"migration_id": id, "sql_hash": hash})
	}
	if out == nil {
		out = []map[string]string{}
	}
	return out, result.Err()
}
