package workflow

import (
	"encoding/json"
	"time"
)

// NodeType defines the classification of a workflow node.
type NodeType string

const (
	// Triggers
	NodeManualTrigger  NodeType = "manual"
	NodeCronTrigger    NodeType = "cron"
	NodeWebhookTrigger NodeType = "webhook"

	// Sources
	NodeRSSSource   NodeType = "rss"
	NodeAPIRequest  NodeType = "api"
	NodeFileWatch   NodeType = "fileWatch"
	NodeKBQuery     NodeType = "kbQuery"

	// AI Processing
	NodeSummarize      NodeType = "summarize"
	NodeTranslate      NodeType = "translate"
	NodeClassify       NodeType = "classify"
	NodeExtractEntities NodeType = "extractEntities"
	NodeCustomPrompt   NodeType = "customPrompt"

	// Transform
	NodeFilter        NodeType = "filter"
	NodeDeduplicate   NodeType = "deduplicate"
	NodeTemplate      NodeType = "template"
	NodeFormatConvert NodeType = "formatConvert"

	// Flow Control
	NodeLoop      NodeType = "loop"
	NodeCondition NodeType = "condition"
	NodeMerge     NodeType = "merge"
	NodeDelay     NodeType = "delay"

	// Store / Output
	NodeSaveToKB     NodeType = "saveToKb"
	NodeSaveMarkdown NodeType = "saveMarkdown"
	NodeExport       NodeType = "export"

	// Notify
	NodeSlack     NodeType = "slack"
	NodeTelegram  NodeType = "telegram"
	NodeEmail     NodeType = "email"
	NodeWebhook   NodeType = "webhookNotify"
	NodeNotification NodeType = "notify"
)

// NodeCategory groups nodes by function.
type NodeCategory string

const (
	CategoryTrigger   NodeCategory = "trigger"
	CategorySource    NodeCategory = "source"
	CategoryAI        NodeCategory = "ai"
	CategoryTransform NodeCategory = "transform"
	CategoryFlow      NodeCategory = "flow"
	CategoryStore     NodeCategory = "store"
	CategoryNotify    NodeCategory = "notify"
)

// NodeDef describes a node type available in the palette.
type NodeDef struct {
	Type        NodeType     `json:"type"`
	Label       string       `json:"label"`
	Category    NodeCategory `json:"category"`
	Icon        string       `json:"icon"`
	Description string       `json:"description"`
	InputPorts  []PortDef    `json:"inputPorts"`
	OutputPorts []PortDef    `json:"outputPorts"`
	ConfigSchema json.RawMessage `json:"configSchema,omitempty"`
}

// PortDef describes an input or output port on a node.
type PortDef struct {
	ID       string `json:"id"`
	Label    string `json:"label"`
	DataType string `json:"dataType"` // "any", "string", "number", "object", "array", "trigger"
}

// WorkflowNode is a concrete node instance in a workflow.
type WorkflowNode struct {
	ID       string          `json:"id"`
	Type     NodeType        `json:"type"`
	Label    string          `json:"label"`
	Position WorkflowPosition `json:"position"`
	Config   json.RawMessage `json:"config"`
}

// WorkflowPosition stores x,y coordinates for canvas layout.
type WorkflowPosition struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

// WorkflowEdge connects two nodes.
type WorkflowEdge struct {
	ID           string `json:"id"`
	SourceNodeID string `json:"source"`
	SourcePortID string `json:"sourcePort,omitempty"`
	TargetNodeID string `json:"target"`
	TargetPortID string `json:"targetPort,omitempty"`
	Label        string `json:"label,omitempty"`
	Condition    string `json:"condition,omitempty"` // For conditional routing
}

// WorkflowDef represents a complete workflow definition.
type WorkflowDef struct {
	ID             string         `json:"id"`
	Name           string         `json:"name"`
	Description    string         `json:"description"`
	Nodes          []WorkflowNode `json:"nodes"`
	Edges          []WorkflowEdge `json:"edges"`
	CronExpression string         `json:"cronExpression"`
	Enabled        bool           `json:"enabled"`
	CreatedAt      time.Time      `json:"createdAt"`
	UpdatedAt      time.Time      `json:"updatedAt"`
}

// ExecutionStatus represents the current state of a workflow run.
type ExecutionStatus string

const (
	StatusRunning   ExecutionStatus = "running"
	StatusSuccess   ExecutionStatus = "success"
	StatusFailed    ExecutionStatus = "failed"
	StatusCancelled ExecutionStatus = "cancelled"
)

// ExecutionRecord stores the result of a workflow execution.
type ExecutionRecord struct {
	ID          string          `json:"id"`
	WorkflowID  string          `json:"workflowId"`
	Status      ExecutionStatus `json:"status"`
	StartedAt   time.Time       `json:"startedAt"`
	FinishedAt  *time.Time      `json:"finishedAt,omitempty"`
	Logs        string          `json:"logs"`
	NodeResults string          `json:"nodeResults"` // JSON: map[nodeID]NodeResult
}

// NodeResult stores the result of a single node execution.
type NodeResult struct {
	NodeID   string `json:"nodeId"`
	Status   string `json:"status"` // "success", "failed", "skipped"
	Output   string `json:"output"` // JSON string
	Error    string `json:"error,omitempty"`
	DurationMs int64 `json:"durationMs"`
}

// --- Request/Response types ---

type CreateWorkflowRequest struct {
	Name        string `json:"name"`
	Description string `json:"description,omitempty"`
}

type UpdateWorkflowRequest struct {
	Name           *string         `json:"name,omitempty"`
	Description    *string         `json:"description,omitempty"`
	Nodes          []WorkflowNode  `json:"nodes,omitempty"`
	Edges          []WorkflowEdge  `json:"edges,omitempty"`
	CronExpression *string         `json:"cronExpression,omitempty"`
	Enabled        *bool           `json:"enabled,omitempty"`
}

type RunWorkflowRequest struct {
	// Optional input data to seed trigger nodes
	Input map[string]interface{} `json:"input,omitempty"`
}
