package agent

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/jmoiron/sqlx"
)

// Handler handles agent-related API requests.
type Handler struct {
	db *sqlx.DB
}

// NewHandler creates a new agent handler.
func NewHandler(db *sqlx.DB) *Handler {
	return &Handler{db: db}
}

// ==================== Agent Profile CRUD ====================

// ListAgents returns all agent profiles.
func (h *Handler) ListAgents(c *gin.Context) {
	roleFilter := c.Query("role")
	statusFilter := c.Query("status")

	query := `SELECT id, name, agent_id, agent_display_name, specialist_type, role, icon, reports_to,
		model, mode, billing_type, auto_approve, cli_passthrough,
		permissions, settings, max_concurrent_sessions, cooldown_sec,
		skip_idle_runs, failure_threshold, consecutive_failures,
		budget_monthly_cents, status, pause_reason, last_run_finished_at,
		created_at, updated_at
		FROM agent_profiles WHERE 1=1`
	var args []interface{}

	if roleFilter != "" {
		query += " AND role = ?"
		args = append(args, roleFilter)
	}
	if statusFilter != "" {
		query += " AND status = ?"
		args = append(args, statusFilter)
	}
	query += " ORDER BY role, name"

	rows, err := h.db.Query(query, args...)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var agents []AgentProfile
	for rows.Next() {
		a, err := scanAgent(rows)
		if err != nil {
			c.JSON(500, gin.H{"error": err.Error()})
			return
		}
		agents = append(agents, a)
	}
	if agents == nil {
		agents = []AgentProfile{}
	}
	c.JSON(200, agents)
}

// GetAgent returns a single agent profile.
func (h *Handler) GetAgent(c *gin.Context) {
	id := c.Param("id")
	row := h.db.QueryRow(`SELECT id, name, agent_id, agent_display_name, specialist_type, role, icon, reports_to,
		model, mode, billing_type, auto_approve, cli_passthrough,
		permissions, settings, max_concurrent_sessions, cooldown_sec,
		skip_idle_runs, failure_threshold, consecutive_failures,
		budget_monthly_cents, status, pause_reason, last_run_finished_at,
		created_at, updated_at
		FROM agent_profiles WHERE id = ?`, id)

	a, err := scanSingleAgent(row)
	if err != nil {
		c.JSON(404, gin.H{"error": "agent not found"})
		return
	}
	c.JSON(200, a)
}

// CreateAgent creates a new agent profile.
func (h *Handler) CreateAgent(c *gin.Context) {
	var req CreateAgentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	if req.Name == "" {
		c.JSON(400, gin.H{"error": "name is required"})
		return
	}
	if !IsValidRole(string(req.Role)) {
		c.JSON(400, gin.H{"error": "invalid role"})
		return
	}

	// Validate specialist_type if role is specialist
	if req.Role == RoleSpecialist && req.SpecialistType != "" {
		if !IsValidSpecialistType(string(req.SpecialistType)) {
			c.JSON(400, gin.H{"error": "invalid specialist_type"})
			return
		}
	}

	// Only one CEO per workspace
	if req.Role == RoleCEO {
		var count int
		h.db.QueryRow("SELECT COUNT(*) FROM agent_profiles WHERE role = ?", RoleCEO).Scan(&count)
		if count > 0 {
			c.JSON(409, gin.H{"error": "a CEO agent already exists"})
			return
		}
	}

	id := uuid.New().String()
	now := time.Now().UTC()
	status := StatusIdle

	perms := req.Permissions
	if perms == nil {
		perms = DefaultPermissions(req.Role)
	}
	permsJSON, _ := json.Marshal(perms)

	if req.MaxConcurrentSessions <= 0 {
		req.MaxConcurrentSessions = 3
	}
	if req.BudgetMonthlyCents <= 0 && req.Role == RoleCEO {
		req.BudgetMonthlyCents = 10000
	}

	settingsJSON, _ := json.Marshal(req.Settings)
	if req.Settings == nil {
		settingsJSON = []byte("{}")
	}

	_, err := h.db.Exec(`INSERT INTO agent_profiles
		(id, name, agent_id, agent_display_name, specialist_type, role, icon, reports_to,
		 model, mode, billing_type, auto_approve, cli_passthrough, permissions, settings,
		 max_concurrent_sessions, budget_monthly_cents,
		 status, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id, req.Name, req.AgentID, req.AgentID, req.SpecialistType,
		req.Role, req.Icon, req.ReportsTo,
		req.Model, req.Mode, req.BillingType, req.AutoApprove, req.CLIPassthrough,
		string(permsJSON), string(settingsJSON),
		req.MaxConcurrentSessions, req.BudgetMonthlyCents,
		status, now, now,
	)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	// Auto-create default instructions based on role
	h.seedInstructions(id, req.Role)

	agent, _ := h.getAgentByID(id)
	c.JSON(200, agent)
}

// UpdateAgent updates an agent profile.
func (h *Handler) UpdateAgent(c *gin.Context) {
	id := c.Param("id")
	var req UpdateAgentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	// Validate specialist_type if provided
	if req.SpecialistType != nil && *req.SpecialistType != "" {
		if !IsValidSpecialistType(string(*req.SpecialistType)) {
			c.JSON(400, gin.H{"error": "invalid specialist_type"})
			return
		}
	}

	now := time.Now().UTC()

	if req.Name != nil {
		h.db.Exec("UPDATE agent_profiles SET name = ?, updated_at = ? WHERE id = ?", *req.Name, now, id)
	}
	if req.SpecialistType != nil {
		h.db.Exec("UPDATE agent_profiles SET specialist_type = ?, updated_at = ? WHERE id = ?", *req.SpecialistType, now, id)
	}
	if req.AgentID != nil {
		h.db.Exec("UPDATE agent_profiles SET agent_id = ?, updated_at = ? WHERE id = ?", *req.AgentID, now, id)
	}
	if req.AgentDisplayName != nil {
		h.db.Exec("UPDATE agent_profiles SET agent_display_name = ?, updated_at = ? WHERE id = ?", *req.AgentDisplayName, now, id)
	}
	if req.Icon != nil {
		h.db.Exec("UPDATE agent_profiles SET icon = ?, updated_at = ? WHERE id = ?", *req.Icon, now, id)
	}
	if req.ReportsTo != nil {
		h.db.Exec("UPDATE agent_profiles SET reports_to = ?, updated_at = ? WHERE id = ?", *req.ReportsTo, now, id)
	}
	if req.Model != nil {
		h.db.Exec("UPDATE agent_profiles SET model = ?, updated_at = ? WHERE id = ?", *req.Model, now, id)
	}
	if req.Mode != nil {
		h.db.Exec("UPDATE agent_profiles SET mode = ?, updated_at = ? WHERE id = ?", *req.Mode, now, id)
	}
	if req.BillingType != nil {
		h.db.Exec("UPDATE agent_profiles SET billing_type = ?, updated_at = ? WHERE id = ?", *req.BillingType, now, id)
	}
	if req.CLIPassthrough != nil {
		h.db.Exec("UPDATE agent_profiles SET cli_passthrough = ?, updated_at = ? WHERE id = ?", *req.CLIPassthrough, now, id)
	}
	if req.AutoApprove != nil {
		h.db.Exec("UPDATE agent_profiles SET auto_approve = ?, updated_at = ? WHERE id = ?", *req.AutoApprove, now, id)
	}
	if req.SkipIdleRuns != nil {
		h.db.Exec("UPDATE agent_profiles SET skip_idle_runs = ?, updated_at = ? WHERE id = ?", *req.SkipIdleRuns, now, id)
	}
	if req.Permissions != nil {
		permsJSON, _ := json.Marshal(req.Permissions)
		h.db.Exec("UPDATE agent_profiles SET permissions = ?, updated_at = ? WHERE id = ?", string(permsJSON), now, id)
	}
	if req.Settings != nil {
		settingsJSON, _ := json.Marshal(req.Settings)
		h.db.Exec("UPDATE agent_profiles SET settings = ?, updated_at = ? WHERE id = ?", string(settingsJSON), now, id)
	}
	if req.MaxConcurrentSessions != nil {
		h.db.Exec("UPDATE agent_profiles SET max_concurrent_sessions = ?, updated_at = ? WHERE id = ?", *req.MaxConcurrentSessions, now, id)
	}
	if req.BudgetMonthlyCents != nil {
		h.db.Exec("UPDATE agent_profiles SET budget_monthly_cents = ?, updated_at = ? WHERE id = ?", *req.BudgetMonthlyCents, now, id)
	}
	if req.FailureThreshold != nil {
		h.db.Exec("UPDATE agent_profiles SET failure_threshold = ?, updated_at = ? WHERE id = ?", *req.FailureThreshold, now, id)
	}
	if req.CooldownSec != nil {
		h.db.Exec("UPDATE agent_profiles SET cooldown_sec = ?, updated_at = ? WHERE id = ?", *req.CooldownSec, now, id)
	}

	agent, err := h.getAgentByID(id)
	if err != nil {
		c.JSON(404, gin.H{"error": "agent not found"})
		return
	}
	c.JSON(200, agent)
}

// UpdateAgentStatus changes an agent's status with validation.
func (h *Handler) UpdateAgentStatus(c *gin.Context) {
	id := c.Param("id")
	var req UpdateStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	// Get current status
	var currentStatus string
	err := h.db.QueryRow("SELECT status FROM agent_profiles WHERE id = ?", id).Scan(&currentStatus)
	if err != nil {
		c.JSON(404, gin.H{"error": "agent not found"})
		return
	}

	if !IsValidStatusTransition(AgentStatus(currentStatus), req.Status) {
		c.JSON(400, gin.H{"error": fmt.Sprintf("invalid status transition from %s to %s", currentStatus, req.Status)})
		return
	}

	now := time.Now().UTC()
	_, err = h.db.Exec("UPDATE agent_profiles SET status = ?, pause_reason = ?, updated_at = ? WHERE id = ?",
		req.Status, req.PauseReason, now, id)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	agent, _ := h.getAgentByID(id)
	c.JSON(200, agent)
}

// DeleteAgent removes an agent and all associated data.
func (h *Handler) DeleteAgent(c *gin.Context) {
	id := c.Param("id")
	_, err := h.db.Exec("DELETE FROM agent_profiles WHERE id = ?", id)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(200, gin.H{"status": "ok"})
}

// ==================== Instructions ====================

// ListInstructions returns all instruction files for an agent.
func (h *Handler) ListInstructions(c *gin.Context) {
	agentID := c.Param("id")
	rows, err := h.db.Query(
		"SELECT id, agent_profile_id, filename, content, is_entry FROM agent_instructions WHERE agent_profile_id = ? ORDER BY is_entry DESC, filename",
		agentID,
	)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var instructions []InstructionFile
	for rows.Next() {
		var inst InstructionFile
		if err := rows.Scan(&inst.ID, &inst.AgentProfileID, &inst.Filename, &inst.Content, &inst.IsEntry); err != nil {
			c.JSON(500, gin.H{"error": err.Error()})
			return
		}
		instructions = append(instructions, inst)
	}
	if instructions == nil {
		instructions = []InstructionFile{}
	}
	c.JSON(200, instructions)
}

// GetInstruction returns a single instruction file content.
func (h *Handler) GetInstruction(c *gin.Context) {
	agentID := c.Param("id")
	filename := c.Param("filename")

	var inst InstructionFile
	err := h.db.QueryRow(
		"SELECT id, agent_profile_id, filename, content, is_entry FROM agent_instructions WHERE agent_profile_id = ? AND filename = ?",
		agentID, filename,
	).Scan(&inst.ID, &inst.AgentProfileID, &inst.Filename, &inst.Content, &inst.IsEntry)
	if err != nil {
		c.JSON(404, gin.H{"error": "instruction not found"})
		return
	}
	c.JSON(200, inst)
}

// UpsertInstruction creates or updates an instruction file.
func (h *Handler) UpsertInstruction(c *gin.Context) {
	agentID := c.Param("id")
	filename := c.Param("filename")

	var req UpsertInstructionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	// Check if exists
	var existingID string
	err := h.db.QueryRow("SELECT id FROM agent_instructions WHERE agent_profile_id = ? AND filename = ?", agentID, filename).Scan(&existingID)
	if err == sql.ErrNoRows {
		// Insert
		id := uuid.New().String()
		_, err = h.db.Exec(
			"INSERT INTO agent_instructions (id, agent_profile_id, filename, content, is_entry) VALUES (?, ?, ?, ?, ?)",
			id, agentID, filename, req.Content, filename == "AGENTS.md",
		)
	} else if err == nil {
		// Update
		_, err = h.db.Exec(
			"UPDATE agent_instructions SET content = ? WHERE id = ?",
			req.Content, existingID,
		)
	}
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	c.JSON(200, gin.H{"status": "ok"})
}

// DeleteInstruction deletes an instruction file.
func (h *Handler) DeleteInstruction(c *gin.Context) {
	agentID := c.Param("id")
	filename := c.Param("filename")

	_, err := h.db.Exec("DELETE FROM agent_instructions WHERE agent_profile_id = ? AND filename = ?", agentID, filename)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(200, gin.H{"status": "ok"})
}

// ==================== Skills ====================

// ListSkills returns all available skills.
func (h *Handler) ListSkills(c *gin.Context) {
	rows, err := h.db.Query("SELECT id, slug, name, description, content, is_system, created_at FROM skills ORDER BY is_system DESC, name")
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var skills []Skill
	for rows.Next() {
		var s Skill
		if err := rows.Scan(&s.ID, &s.Slug, &s.Name, &s.Description, &s.Content, &s.IsSystem, &s.CreatedAt); err != nil {
			c.JSON(500, gin.H{"error": err.Error()})
			return
		}
		skills = append(skills, s)
	}
	if skills == nil {
		skills = []Skill{}
	}
	c.JSON(200, skills)
}

// CreateSkill creates a new skill.
func (h *Handler) CreateSkill(c *gin.Context) {
	var req struct {
		Slug        string `json:"slug"`
		Name        string `json:"name"`
		Description string `json:"description,omitempty"`
		Content     string `json:"content"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}
	if req.Slug == "" || req.Name == "" {
		c.JSON(400, gin.H{"error": "slug and name are required"})
		return
	}

	id := uuid.New().String()
	now := time.Now().UTC()
	_, err := h.db.Exec(
		"INSERT INTO skills (id, slug, name, description, content, is_system, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)",
		id, req.Slug, req.Name, req.Description, req.Content, now,
	)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	var s Skill
	h.db.QueryRow("SELECT id, slug, name, description, content, is_system, created_at FROM skills WHERE id = ?", id).
		Scan(&s.ID, &s.Slug, &s.Name, &s.Description, &s.Content, &s.IsSystem, &s.CreatedAt)
	c.JSON(200, s)
}

// UpdateSkill updates an existing skill.
func (h *Handler) UpdateSkill(c *gin.Context) {
	skillID := c.Param("skillId")
	var req struct {
		Slug        *string `json:"slug,omitempty"`
		Name        *string `json:"name,omitempty"`
		Description *string `json:"description,omitempty"`
		Content     *string `json:"content,omitempty"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	// Check exists
	var existingID string
	err := h.db.QueryRow("SELECT id FROM skills WHERE id = ?", skillID).Scan(&existingID)
	if err == sql.ErrNoRows {
		c.JSON(404, gin.H{"error": "skill not found"})
		return
	}
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	if req.Slug != nil {
		h.db.Exec("UPDATE skills SET slug = ? WHERE id = ?", *req.Slug, skillID)
	}
	if req.Name != nil {
		h.db.Exec("UPDATE skills SET name = ? WHERE id = ?", *req.Name, skillID)
	}
	if req.Description != nil {
		h.db.Exec("UPDATE skills SET description = ? WHERE id = ?", *req.Description, skillID)
	}
	if req.Content != nil {
		h.db.Exec("UPDATE skills SET content = ? WHERE id = ?", *req.Content, skillID)
	}

	var s Skill
	h.db.QueryRow("SELECT id, slug, name, description, content, is_system, created_at FROM skills WHERE id = ?", skillID).
		Scan(&s.ID, &s.Slug, &s.Name, &s.Description, &s.Content, &s.IsSystem, &s.CreatedAt)
	c.JSON(200, s)
}

// DeleteSkill deletes a skill and removes all agent bindings.
func (h *Handler) DeleteSkill(c *gin.Context) {
	skillID := c.Param("skillId")

	// Check if system skill
	var isSystem bool
	h.db.QueryRow("SELECT is_system FROM skills WHERE id = ?", skillID).Scan(&isSystem)
	if isSystem {
		c.JSON(403, gin.H{"error": "system skills cannot be deleted"})
		return
	}

	tx, err := h.db.Begin()
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer tx.Rollback()

	tx.Exec("DELETE FROM agent_skills WHERE skill_id = ?", skillID)
	result, err := tx.Exec("DELETE FROM skills WHERE id = ? AND is_system = 0", skillID)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	affected, _ := result.RowsAffected()
	if affected == 0 {
		c.JSON(404, gin.H{"error": "skill not found"})
		return
	}

	if err := tx.Commit(); err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(200, gin.H{"status": "ok"})
}

// GetAgentSkills returns skills bound to an agent.
func (h *Handler) GetAgentSkills(c *gin.Context) {
	agentID := c.Param("id")
	rows, err := h.db.Query(`
		SELECT s.id, s.slug, s.name, s.description, s.content, s.is_system, s.created_at
		FROM skills s
		INNER JOIN agent_skills ags ON ags.skill_id = s.id
		WHERE ags.agent_id = ?
		ORDER BY s.name`, agentID)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var skills []Skill
	for rows.Next() {
		var s Skill
		if err := rows.Scan(&s.ID, &s.Slug, &s.Name, &s.Description, &s.Content, &s.IsSystem, &s.CreatedAt); err != nil {
			c.JSON(500, gin.H{"error": err.Error()})
			return
		}
		skills = append(skills, s)
	}
	if skills == nil {
		skills = []Skill{}
	}
	c.JSON(200, skills)
}

// BindSkills binds a list of skills to an agent (replaces existing bindings).
func (h *Handler) BindSkills(c *gin.Context) {
	agentID := c.Param("id")
	var req BindSkillsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	tx, err := h.db.Begin()
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer tx.Rollback()

	// Remove old bindings
	tx.Exec("DELETE FROM agent_skills WHERE agent_id = ?", agentID)
	// Add new bindings
	for _, skillID := range req.SkillIDs {
		tx.Exec("INSERT OR IGNORE INTO agent_skills (agent_id, skill_id) VALUES (?, ?)", agentID, skillID)
	}

	if err := tx.Commit(); err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(200, gin.H{"status": "ok"})
}

// ==================== Memory ====================

// ListMemory returns memory entries for an agent, optionally filtered by layer.
func (h *Handler) ListMemory(c *gin.Context) {
	agentID := c.Param("id")
	layer := c.Query("layer")

	query := "SELECT id, agent_profile_id, layer, key, content, COALESCE(metadata,''), created_at, updated_at FROM agent_memories WHERE agent_profile_id = ?"
	var args []interface{}
	args = append(args, agentID)

	if layer != "" {
		query += " AND layer = ?"
		args = append(args, layer)
	}
	query += " ORDER BY layer, key"

	rows, err := h.db.Query(query, args...)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var memories []AgentMemory
	for rows.Next() {
		var m AgentMemory
		if err := rows.Scan(&m.ID, &m.AgentProfileID, &m.Layer, &m.Key, &m.Content, &m.Metadata, &m.CreatedAt, &m.UpdatedAt); err != nil {
			c.JSON(500, gin.H{"error": err.Error()})
			return
		}
		memories = append(memories, m)
	}
	if memories == nil {
		memories = []AgentMemory{}
	}
	c.JSON(200, memories)
}

// UpsertMemory creates or updates a memory entry.
func (h *Handler) UpsertMemory(c *gin.Context) {
	agentID := c.Param("id")
	var req UpsertMemoryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	now := time.Now().UTC().Format(time.RFC3339)

	// Check existing
	var existingID string
	err := h.db.QueryRow(
		"SELECT id FROM agent_memories WHERE agent_profile_id = ? AND layer = ? AND key = ?",
		agentID, req.Layer, req.Key,
	).Scan(&existingID)

	if err == sql.ErrNoRows {
		id := uuid.New().String()
		_, err = h.db.Exec(
			"INSERT INTO agent_memories (id, agent_profile_id, layer, key, content, metadata, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
			id, agentID, req.Layer, req.Key, req.Content, req.Metadata, now, now,
		)
	} else if err == nil {
		_, err = h.db.Exec(
			"UPDATE agent_memories SET content = ?, metadata = ?, updated_at = ? WHERE id = ?",
			req.Content, req.Metadata, now, existingID,
		)
	}
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(200, gin.H{"status": "ok"})
}

// DeleteMemory deletes a single memory entry.
func (h *Handler) DeleteMemory(c *gin.Context) {
	agentID := c.Param("id")
	entryID := c.Param("entryId")

	_, err := h.db.Exec("DELETE FROM agent_memories WHERE id = ? AND agent_profile_id = ?", entryID, agentID)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(200, gin.H{"status": "ok"})
}

// ClearAllMemory deletes all memory entries for an agent.
func (h *Handler) ClearAllMemory(c *gin.Context) {
	agentID := c.Param("id")
	_, err := h.db.Exec("DELETE FROM agent_memories WHERE agent_profile_id = ?", agentID)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(200, gin.H{"status": "ok"})
}

// ==================== MCP Config ====================

// GetMcpConfig returns the MCP configuration for an agent.
func (h *Handler) GetMcpConfig(c *gin.Context) {
	agentID := c.Param("id")

	var cfg McpConfig
	var serversStr, metaStr string
	err := h.db.QueryRow(
		"SELECT id, profile_id, enabled, servers, COALESCE(meta, '{}') FROM agent_mcp_configs WHERE profile_id = ?",
		agentID,
	).Scan(&cfg.ID, &cfg.ProfileID, &cfg.Enabled, &serversStr, &metaStr)

	if err == sql.ErrNoRows {
		c.JSON(200, McpConfig{ProfileID: agentID, Enabled: false, Servers: map[string]interface{}{}, Meta: map[string]interface{}{}})
		return
	}
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	json.Unmarshal([]byte(serversStr), &cfg.Servers)
	json.Unmarshal([]byte(metaStr), &cfg.Meta)
	if cfg.Servers == nil {
		cfg.Servers = map[string]interface{}{}
	}
	if cfg.Meta == nil {
		cfg.Meta = map[string]interface{}{}
	}

	c.JSON(200, cfg)
}

// UpsertMcpConfig creates or updates the MCP configuration for an agent.
func (h *Handler) UpsertMcpConfig(c *gin.Context) {
	agentID := c.Param("id")
	var req UpsertMcpRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	serversJSON, _ := json.Marshal(req.Servers)
	metaJSON, _ := json.Marshal(req.Meta)

	var existingID string
	err := h.db.QueryRow("SELECT id FROM agent_mcp_configs WHERE profile_id = ?", agentID).Scan(&existingID)
	if err == sql.ErrNoRows {
		id := uuid.New().String()
		_, err = h.db.Exec(
			"INSERT INTO agent_mcp_configs (id, profile_id, enabled, servers, meta) VALUES (?, ?, ?, ?, ?)",
			id, agentID, req.Enabled, string(serversJSON), string(metaJSON),
		)
	} else if err == nil {
		_, err = h.db.Exec(
			"UPDATE agent_mcp_configs SET enabled = ?, servers = ?, meta = ? WHERE id = ?",
			req.Enabled, string(serversJSON), string(metaJSON), existingID,
		)
	}
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(200, gin.H{"status": "ok"})
}

// ==================== Helpers ====================

func (h *Handler) getAgentByID(id string) (*AgentProfile, error) {
	row := h.db.QueryRow(`SELECT id, name, agent_id, agent_display_name, specialist_type, role, icon, reports_to,
		model, mode, billing_type, auto_approve, cli_passthrough,
		permissions, settings, max_concurrent_sessions, cooldown_sec,
		skip_idle_runs, failure_threshold, consecutive_failures,
		budget_monthly_cents, status, pause_reason, last_run_finished_at,
		created_at, updated_at
		FROM agent_profiles WHERE id = ?`, id)
	return scanSingleAgentPtr(row)
}

func (h *Handler) seedInstructions(agentID string, role AgentRole) {
	templates := map[AgentRole]map[string]string{
		RoleCEO: {
			"AGENTS.md":    getCeoAgentsMd(),
			"HEARTBEAT.md": getCeoHeartbeatMd(),
		},
		RoleWorker: {
			"AGENTS.md": getWorkerAgentsMd(),
		},
		RoleSpecialist: {
			"AGENTS.md": getSpecialistAgentsMd(),
		},
		RoleSecurity: {
			"AGENTS.md": getSecurityAgentsMd(),
		},
		RoleQA: {
			"AGENTS.md": getQaAgentsMd(),
		},
		RoleDevOps: {
			"AGENTS.md": getDevOpsAgentsMd(),
		},
		RoleAssistant: {
			"AGENTS.md": getAssistantAgentsMd(),
		},
	}

	if files, ok := templates[role]; ok {
		for filename, content := range files {
			id := uuid.New().String()
			isEntry := filename == "AGENTS.md"
			h.db.Exec(
				"INSERT INTO agent_instructions (id, agent_profile_id, filename, content, is_entry) VALUES (?, ?, ?, ?, ?)",
				id, agentID, filename, content, isEntry,
			)
		}
		log.Printf("seeded %d instruction files for agent %s (%s)", len(files), agentID, role)
	}
}

// scanAgent is used for multi-row queries
func scanAgent(rows *sql.Rows) (AgentProfile, error) {
	var a AgentProfile
	var permsJSON, settingsJSON sql.NullString
	var lastRun sql.NullTime

	err := rows.Scan(&a.ID, &a.Name, &a.AgentID, &a.AgentDisplayName,
		&a.SpecialistType,
		&a.Role, &a.Icon, &a.ReportsTo,
		&a.Model, &a.Mode, &a.BillingType, &a.AutoApprove, &a.CLIPassthrough,
		&permsJSON, &settingsJSON,
		&a.MaxConcurrentSessions, &a.CooldownSec,
		&a.SkipIdleRuns, &a.FailureThreshold, &a.ConsecutiveFailures,
		&a.BudgetMonthlyCents, &a.Status, &a.PauseReason, &lastRun,
		&a.CreatedAt, &a.UpdatedAt,
	)
	if err != nil {
		return a, err
	}

	if permsJSON.Valid {
		json.Unmarshal([]byte(permsJSON.String), &a.Permissions)
	}
	if settingsJSON.Valid {
		json.Unmarshal([]byte(settingsJSON.String), &a.Settings)
	}
	if lastRun.Valid {
		a.LastRunFinishedAt = &lastRun.Time
	}
	return a, nil
}

// scanSingleAgent is used for single-row queries (sql.Row)
func scanSingleAgent(row *sql.Row) (AgentProfile, error) {
	var a AgentProfile
	var permsJSON, settingsJSON sql.NullString
	var lastRun sql.NullTime

	err := row.Scan(&a.ID, &a.Name, &a.AgentID, &a.AgentDisplayName,
		&a.SpecialistType,
		&a.Role, &a.Icon, &a.ReportsTo,
		&a.Model, &a.Mode, &a.BillingType, &a.AutoApprove, &a.CLIPassthrough,
		&permsJSON, &settingsJSON,
		&a.MaxConcurrentSessions, &a.CooldownSec,
		&a.SkipIdleRuns, &a.FailureThreshold, &a.ConsecutiveFailures,
		&a.BudgetMonthlyCents, &a.Status, &a.PauseReason, &lastRun,
		&a.CreatedAt, &a.UpdatedAt,
	)
	if err != nil {
		return a, err
	}

	if permsJSON.Valid {
		json.Unmarshal([]byte(permsJSON.String), &a.Permissions)
	}
	if settingsJSON.Valid {
		json.Unmarshal([]byte(settingsJSON.String), &a.Settings)
	}
	if lastRun.Valid {
		a.LastRunFinishedAt = &lastRun.Time
	}
	return a, nil
}

func scanSingleAgentPtr(row *sql.Row) (*AgentProfile, error) {
	a, err := scanSingleAgent(row)
	if err != nil {
		return nil, err
	}
	return &a, nil
}
