package agent

import "time"

// AgentRole defines the organizational role of an agent.
type AgentRole string

const (
	RoleCEO        AgentRole = "ceo"
	RoleWorker     AgentRole = "worker"
	RoleSpecialist AgentRole = "specialist"
	RoleAssistant  AgentRole = "assistant"
	RoleSecurity   AgentRole = "security"
	RoleQA         AgentRole = "qa"
	RoleDevOps     AgentRole = "devops"
)

// SpecialistType defines the specialist sub-type when Role is "specialist".
type SpecialistType string

const (
	SpecialistWorkflow SpecialistType = "workflow"
	SpecialistWriting  SpecialistType = "writing"
	SpecialistPPT      SpecialistType = "ppt"
	SpecialistRSS      SpecialistType = "rss"
)

// IsValidSpecialistType checks if a specialist type string is valid.
func IsValidSpecialistType(t string) bool {
	switch SpecialistType(t) {
	case SpecialistWorkflow, SpecialistWriting, SpecialistPPT, SpecialistRSS:
		return true
	default:
		return false
	}
}

// AgentStatus defines the runtime status of an agent.
type AgentStatus string

const (
	StatusIdle            AgentStatus = "idle"
	StatusWorking         AgentStatus = "working"
	StatusPaused          AgentStatus = "paused"
	StatusStopped         AgentStatus = "stopped"
	StatusPendingApproval AgentStatus = "pending_approval"
)

// ValidStatusTransitions defines allowed status transitions.
var ValidStatusTransitions = map[AgentStatus][]AgentStatus{
	StatusIdle:            {StatusWorking, StatusPaused, StatusStopped, StatusPendingApproval},
	StatusWorking:         {StatusIdle, StatusPaused, StatusStopped},
	StatusPaused:          {StatusIdle, StatusStopped},
	StatusStopped:         {StatusIdle},
	StatusPendingApproval: {StatusIdle, StatusStopped},
}

// DefaultPermissions returns the default permissions for a given role.
func DefaultPermissions(role AgentRole) map[string]interface{} {
	switch role {
	case RoleCEO:
		return map[string]interface{}{
			"can_create_tasks":       true,
			"can_assign_tasks":       true,
			"can_create_agents":      true,
			"can_approve":            true,
			"can_manage_own_skills":  true,
			"can_spawn_subagents":    true,
			"max_subtask_depth":      3,
		}
	case RoleWorker:
		return map[string]interface{}{
			"can_create_tasks":       true,
			"can_assign_tasks":       true,
			"can_create_agents":      false,
			"can_approve":            false,
			"can_manage_own_skills":  false,
			"can_spawn_subagents":    false,
			"max_subtask_depth":      1,
		}
	case RoleSpecialist:
		return map[string]interface{}{
			"can_create_tasks":       true,
			"can_assign_tasks":       false,
			"can_create_agents":      false,
			"can_approve":            false,
			"can_manage_own_skills":  true,
			"can_spawn_subagents":    false,
			"max_subtask_depth":      1,
		}
	case RoleAssistant:
		return map[string]interface{}{
			"can_create_tasks":       true,
			"can_assign_tasks":       true,
			"can_create_agents":      false,
			"can_approve":            false,
			"can_manage_own_skills":  true,
			"can_spawn_subagents":    false,
			"max_subtask_depth":      2,
		}
	case RoleSecurity:
		return map[string]interface{}{
			"can_create_tasks":       true,
			"can_assign_tasks":       false,
			"can_create_agents":      false,
			"can_approve":            true,
			"can_manage_own_skills":  true,
			"can_spawn_subagents":    false,
			"max_subtask_depth":      1,
		}
	case RoleQA:
		return map[string]interface{}{
			"can_create_tasks":       true,
			"can_assign_tasks":       false,
			"can_create_agents":      false,
			"can_approve":            true,
			"can_manage_own_skills":  true,
			"can_spawn_subagents":    false,
			"max_subtask_depth":      1,
		}
	case RoleDevOps:
		return map[string]interface{}{
			"can_create_tasks":       true,
			"can_assign_tasks":       false,
			"can_create_agents":      false,
			"can_approve":            false,
			"can_manage_own_skills":  true,
			"can_spawn_subagents":    false,
			"max_subtask_depth":      1,
		}
	default:
		return map[string]interface{}{}
	}
}

// IsValidRole checks if a role string is a valid AgentRole.
func IsValidRole(role string) bool {
	switch AgentRole(role) {
	case RoleCEO, RoleWorker, RoleSpecialist, RoleAssistant, RoleSecurity, RoleQA, RoleDevOps:
		return true
	default:
		return false
	}
}

// IsValidStatusTransition checks if a status transition is allowed.
func IsValidStatusTransition(from, to AgentStatus) bool {
	for _, allowed := range ValidStatusTransitions[from] {
		if allowed == to {
			return true
		}
	}
	return false
}

// AgentProfile represents an AI agent configuration.
type AgentProfile struct {
	ID               string                 `json:"id"`
	Name             string                 `json:"name"`
	AgentID          string                 `json:"agent_id"`
	AgentDisplayName string                 `json:"agent_display_name"`
	Role             AgentRole              `json:"role"`
	SpecialistType   SpecialistType         `json:"specialist_type,omitempty"`
	Icon             string                 `json:"icon,omitempty"`
	ReportsTo        string                 `json:"reports_to,omitempty"`
	Model            string                 `json:"model,omitempty"`
	Mode             string                 `json:"mode,omitempty"`
	BillingType      string                 `json:"billing_type,omitempty"`
	AutoApprove      bool                   `json:"auto_approve"`
	CLIPassthrough   bool                   `json:"cli_passthrough"`
	Permissions      map[string]interface{} `json:"permissions,omitempty"`
	Settings         map[string]interface{} `json:"settings,omitempty"`
	MaxConcurrentSessions int              `json:"max_concurrent_sessions"`
	CooldownSec           int              `json:"cooldown_sec"`
	SkipIdleRuns          bool             `json:"skip_idle_runs"`
	FailureThreshold      *int             `json:"failure_threshold,omitempty"`
	ConsecutiveFailures   int              `json:"consecutive_failures"`
	BudgetMonthlyCents    int              `json:"budget_monthly_cents"`
	Status             AgentStatus `json:"status"`
	PauseReason        string      `json:"pause_reason,omitempty"`
	LastRunFinishedAt  *time.Time  `json:"last_run_finished_at,omitempty"`
	CreatedAt          time.Time   `json:"created_at"`
	UpdatedAt          time.Time   `json:"updated_at"`
}

// InstructionFile represents a markdown instruction file for an agent.
type InstructionFile struct {
	ID             string `json:"id"`
	AgentProfileID string `json:"agent_profile_id"`
	Filename       string `json:"filename"`
	Content        string `json:"content"`
	IsEntry        bool   `json:"is_entry"`
}

// AgentMemory represents a persistent memory entry for an agent.
type AgentMemory struct {
	ID             string `json:"id"`
	AgentProfileID string `json:"agent_profile_id"`
	Layer          string `json:"layer"`
	Key            string `json:"key"`
	Content        string `json:"content"`
	Metadata       string `json:"metadata,omitempty"`
	CreatedAt      string `json:"created_at"`
	UpdatedAt      string `json:"updated_at"`
}

// McpConfig represents MCP server configuration for an agent.
type McpConfig struct {
	ID        string                 `json:"id"`
	ProfileID string                 `json:"profile_id"`
	Enabled   bool                   `json:"enabled"`
	Servers   map[string]interface{} `json:"servers"`
	Meta      map[string]interface{} `json:"meta,omitempty"`
}

// Skill represents a reusable skill (markdown instruction set).
type Skill struct {
	ID          string `json:"id"`
	Slug        string `json:"slug"`
	Name        string `json:"name"`
	Description string `json:"description,omitempty"`
	Content     string `json:"content"`
	IsSystem    bool   `json:"is_system"`
	CreatedAt   string `json:"created_at"`
}

// AgentSkill represents the many-to-many relationship between agents and skills.
type AgentSkill struct {
	AgentID string `json:"agent_id"`
	SkillID string `json:"skill_id"`
}

// --- Request / Response types ---

type CreateAgentRequest struct {
	Name                  string                 `json:"name"`
	Role                  AgentRole              `json:"role"`
	SpecialistType        SpecialistType         `json:"specialist_type,omitempty"`
	Icon                  string                 `json:"icon,omitempty"`
	ReportsTo             string                 `json:"reports_to,omitempty"`
	AgentID               string                 `json:"agent_id,omitempty"`
	Model                 string                 `json:"model,omitempty"`
	Mode                  string                 `json:"mode,omitempty"`
	BillingType           string                 `json:"billing_type,omitempty"`
	CLIPassthrough        bool                   `json:"cli_passthrough"`
	AutoApprove           bool                   `json:"auto_approve"`
	MaxConcurrentSessions int                    `json:"max_concurrent_sessions"`
	BudgetMonthlyCents    int                    `json:"budget_monthly_cents"`
	Permissions           map[string]interface{} `json:"permissions,omitempty"`
	Settings              map[string]interface{} `json:"settings,omitempty"`
}

type UpdateAgentRequest struct {
	Name                  *string                `json:"name,omitempty"`
	SpecialistType        *SpecialistType        `json:"specialist_type,omitempty"`
	AgentID               *string                `json:"agent_id,omitempty"`
	AgentDisplayName      *string                `json:"agent_display_name,omitempty"`
	Icon                  *string                `json:"icon,omitempty"`
	ReportsTo             *string                `json:"reports_to,omitempty"`
	Model                 *string                `json:"model,omitempty"`
	Mode                  *string                `json:"mode,omitempty"`
	BillingType           *string                `json:"billing_type,omitempty"`
	CLIPassthrough        *bool                  `json:"cli_passthrough,omitempty"`
	AutoApprove           *bool                  `json:"auto_approve"`
	SkipIdleRuns          *bool                  `json:"skip_idle_runs,omitempty"`
	MaxConcurrentSessions *int                   `json:"max_concurrent_sessions,omitempty"`
	BudgetMonthlyCents    *int                   `json:"budget_monthly_cents,omitempty"`
	Permissions           map[string]interface{} `json:"permissions,omitempty"`
	Settings              map[string]interface{} `json:"settings,omitempty"`
	FailureThreshold      *int                   `json:"failure_threshold,omitempty"`
	CooldownSec           *int                   `json:"cooldown_sec,omitempty"`
}

type UpdateStatusRequest struct {
	Status     AgentStatus `json:"status"`
	PauseReason string      `json:"pause_reason,omitempty"`
}

type UpsertInstructionRequest struct {
	Content string `json:"content"`
}

type UpsertMemoryRequest struct {
	Layer    string `json:"layer"`
	Key      string `json:"key"`
	Content  string `json:"content"`
	Metadata string `json:"metadata,omitempty"`
}

type UpsertMcpRequest struct {
	Enabled bool                   `json:"enabled"`
	Servers map[string]interface{} `json:"servers"`
	Meta    map[string]interface{} `json:"meta,omitempty"`
}

type BindSkillsRequest struct {
	SkillIDs []string `json:"skill_ids"`
}
