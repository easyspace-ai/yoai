package workflow

import (
	"encoding/json"
	"log"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/jmoiron/sqlx"
)

// Handler handles workflow-related API requests.
type Handler struct {
	db     *sqlx.DB
	engine *Engine
}

// NewHandler creates a new workflow handler.
func NewHandler(db *sqlx.DB) *Handler {
	return &Handler{
		db:     db,
		engine: NewEngine(db),
	}
}

// ==================== Node Palette ====================

// GetPalette returns all available node types.
func (h *Handler) GetPalette(c *gin.Context) {
	c.JSON(200, NodePalette())
}

// ==================== Workflow CRUD ====================

// ListWorkflows returns all workflows.
func (h *Handler) ListWorkflows(c *gin.Context) {
	rows, err := h.db.Query(
		`SELECT id, name, description, nodes, edges, cron_expression, enabled, created_at, updated_at
		 FROM workflows ORDER BY updated_at DESC`)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var workflows []WorkflowDef
	for rows.Next() {
		var wf WorkflowDef
		var nodesJSON, edgesJSON string
		if err := rows.Scan(&wf.ID, &wf.Name, &wf.Description, &nodesJSON, &edgesJSON,
			&wf.CronExpression, &wf.Enabled, &wf.CreatedAt, &wf.UpdatedAt); err != nil {
			c.JSON(500, gin.H{"error": err.Error()})
			return
		}
		json.Unmarshal([]byte(nodesJSON), &wf.Nodes)
		json.Unmarshal([]byte(edgesJSON), &wf.Edges)
		if wf.Nodes == nil {
			wf.Nodes = []WorkflowNode{}
		}
		if wf.Edges == nil {
			wf.Edges = []WorkflowEdge{}
		}
		workflows = append(workflows, wf)
	}
	if workflows == nil {
		workflows = []WorkflowDef{}
	}
	c.JSON(200, workflows)
}

// GetWorkflow returns a single workflow.
func (h *Handler) GetWorkflow(c *gin.Context) {
	id := c.Param("id")
	var wf WorkflowDef
	var nodesJSON, edgesJSON string
	err := h.db.QueryRow(
		`SELECT id, name, description, nodes, edges, cron_expression, enabled, created_at, updated_at
		 FROM workflows WHERE id = ?`, id,
	).Scan(&wf.ID, &wf.Name, &wf.Description, &nodesJSON, &edgesJSON,
		&wf.CronExpression, &wf.Enabled, &wf.CreatedAt, &wf.UpdatedAt)
	if err != nil {
		c.JSON(404, gin.H{"error": "workflow not found"})
		return
	}
	json.Unmarshal([]byte(nodesJSON), &wf.Nodes)
	json.Unmarshal([]byte(edgesJSON), &wf.Edges)
	if wf.Nodes == nil {
		wf.Nodes = []WorkflowNode{}
	}
	if wf.Edges == nil {
		wf.Edges = []WorkflowEdge{}
	}
	c.JSON(200, wf)
}

// CreateWorkflow creates a new workflow.
func (h *Handler) CreateWorkflow(c *gin.Context) {
	var req CreateWorkflowRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}
	if req.Name == "" {
		c.JSON(400, gin.H{"error": "name is required"})
		return
	}

	id := uuid.New().String()
	now := time.Now().UTC()
	nodesJSON := "[]"
	edgesJSON := "[]"

	_, err := h.db.Exec(
		`INSERT INTO workflows (id, name, description, nodes, edges, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		id, req.Name, req.Description, nodesJSON, edgesJSON, now, now,
	)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	wf := WorkflowDef{
		ID: id, Name: req.Name, Description: req.Description,
		Nodes: []WorkflowNode{}, Edges: []WorkflowEdge{},
		CreatedAt: now, UpdatedAt: now,
	}
	c.JSON(200, wf)
}

// UpdateWorkflow updates a workflow's metadata, nodes, or edges.
func (h *Handler) UpdateWorkflow(c *gin.Context) {
	id := c.Param("id")
	var req UpdateWorkflowRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	now := time.Now().UTC()

	if req.Name != nil {
		h.db.Exec("UPDATE workflows SET name = ?, updated_at = ? WHERE id = ?", *req.Name, now, id)
	}
	if req.Description != nil {
		h.db.Exec("UPDATE workflows SET description = ?, updated_at = ? WHERE id = ?", *req.Description, now, id)
	}
	if req.Nodes != nil {
		nodesJSON, _ := json.Marshal(req.Nodes)
		h.db.Exec("UPDATE workflows SET nodes = ?, updated_at = ? WHERE id = ?", string(nodesJSON), now, id)
	}
	if req.Edges != nil {
		edgesJSON, _ := json.Marshal(req.Edges)
		h.db.Exec("UPDATE workflows SET edges = ?, updated_at = ? WHERE id = ?", string(edgesJSON), now, id)
	}
	if req.CronExpression != nil {
		h.db.Exec("UPDATE workflows SET cron_expression = ?, updated_at = ? WHERE id = ?", *req.CronExpression, now, id)
	}
	if req.Enabled != nil {
		h.db.Exec("UPDATE workflows SET enabled = ?, updated_at = ? WHERE id = ?", *req.Enabled, now, id)
	}

	// Return updated workflow
	wf, err := h.getWorkflowByID(id)
	if err != nil {
		c.JSON(404, gin.H{"error": "workflow not found"})
		return
	}
	c.JSON(200, wf)
}

// DeleteWorkflow removes a workflow and its execution logs.
func (h *Handler) DeleteWorkflow(c *gin.Context) {
	id := c.Param("id")
	_, err := h.db.Exec("DELETE FROM workflows WHERE id = ?", id)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(200, gin.H{"status": "ok"})
}

// ==================== Execution ====================

// RunWorkflow executes a workflow and returns the execution record.
func (h *Handler) RunWorkflow(c *gin.Context) {
	id := c.Param("id")

	wf, err := h.getWorkflowByID(id)
	if err != nil {
		c.JSON(404, gin.H{"error": "workflow not found"})
		return
	}

	var req RunWorkflowRequest
	c.ShouldBindJSON(&req)

	// Execute workflow
	record := h.engine.Execute(wf, req.Input)

	// Persist execution record
	now := time.Now().UTC()
	if record.FinishedAt == nil {
		record.FinishedAt = &now
	}
	execID := uuid.New().String()
	_, dbErr := h.db.Exec(
		`INSERT INTO workflow_executions (id, workflow_id, status, started_at, finished_at, logs, node_results)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		execID, id, record.Status, record.StartedAt, record.FinishedAt, record.Logs, record.NodeResults,
	)
	if dbErr != nil {
		log.Printf("failed to persist execution: %v", dbErr)
	}
	record.ID = execID

	c.JSON(200, record)
}

// ListExecutions returns execution logs for a workflow.
func (h *Handler) ListExecutions(c *gin.Context) {
	workflowID := c.Param("id")

	rows, err := h.db.Query(
		`SELECT id, workflow_id, status, started_at, finished_at, logs, COALESCE(node_results,'{}')
		 FROM workflow_executions WHERE workflow_id = ? ORDER BY started_at DESC LIMIT 50`,
		workflowID,
	)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var records []ExecutionRecord
	for rows.Next() {
		var rec ExecutionRecord
		if err := rows.Scan(&rec.ID, &rec.WorkflowID, &rec.Status, &rec.StartedAt, &rec.FinishedAt, &rec.Logs, &rec.NodeResults); err != nil {
			c.JSON(500, gin.H{"error": err.Error()})
			return
		}
		records = append(records, rec)
	}
	if records == nil {
		records = []ExecutionRecord{}
	}
	c.JSON(200, records)
}

// GetExecution returns a single execution record.
func (h *Handler) GetExecution(c *gin.Context) {
	workflowID := c.Param("id")
	execID := c.Param("execId")

	var rec ExecutionRecord
	err := h.db.QueryRow(
		`SELECT id, workflow_id, status, started_at, finished_at, logs, COALESCE(node_results,'{}')
		 FROM workflow_executions WHERE id = ? AND workflow_id = ?`, execID, workflowID,
	).Scan(&rec.ID, &rec.WorkflowID, &rec.Status, &rec.StartedAt, &rec.FinishedAt, &rec.Logs, &rec.NodeResults)
	if err != nil {
		c.JSON(404, gin.H{"error": "execution not found"})
		return
	}
	c.JSON(200, rec)
}

// ==================== Helpers ====================

func (h *Handler) getWorkflowByID(id string) (*WorkflowDef, error) {
	var w WorkflowDef
	var nodesJSON, edgesJSON string
	err := h.db.QueryRow(
		`SELECT id, name, description, nodes, edges, cron_expression, enabled, created_at, updated_at
		 FROM workflows WHERE id = ?`, id,
	).Scan(&w.ID, &w.Name, &w.Description, &nodesJSON, &edgesJSON,
		&w.CronExpression, &w.Enabled, &w.CreatedAt, &w.UpdatedAt)
	if err != nil {
		return nil, err
	}
	json.Unmarshal([]byte(nodesJSON), &w.Nodes)
	json.Unmarshal([]byte(edgesJSON), &w.Edges)
	if w.Nodes == nil {
		w.Nodes = []WorkflowNode{}
	}
	if w.Edges == nil {
		w.Edges = []WorkflowEdge{}
	}
	return &w, nil
}
