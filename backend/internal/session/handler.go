package session

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/jmoiron/sqlx"

	"github.com/leven/workbench/internal/feed"
)

// Handler handles session-related API requests.
type Handler struct {
	db          *sqlx.DB
	bridge      *EventBridge
	feedHandler *feed.Handler
	activeAgents map[string]*PiClient // sessionID -> running PiClient
	agentMu     sync.Mutex
}

// NewHandler creates a new session handler.
func NewHandler(db *sqlx.DB, bridge *EventBridge, feedHandler *feed.Handler) *Handler {
	return &Handler{
		db:           db,
		bridge:       bridge,
		feedHandler:  feedHandler,
		activeAgents: make(map[string]*PiClient),
	}
}

// ==================== Session CRUD ====================

// ListSessions returns all sessions, ordered by most recent first.
func (h *Handler) ListSessions(c *gin.Context) {
	status := c.Query("status")
	agentID := c.Query("agent_id")

	query := `SELECT id, title, agent_id, status, created_at, updated_at FROM sessions WHERE 1=1`
	var args []interface{}

	if status != "" {
		query += " AND status = ?"
		args = append(args, status)
	}
	if agentID != "" {
		query += " AND agent_id = ?"
		args = append(args, agentID)
	}
	query += " ORDER BY updated_at DESC"

	rows, err := h.db.Query(query, args...)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var sessions []Session
	for rows.Next() {
		var s Session
		if err := rows.Scan(&s.ID, &s.Title, &s.AgentID, &s.Status, &s.CreatedAt, &s.UpdatedAt); err != nil {
			c.JSON(500, gin.H{"error": err.Error()})
			return
		}
		sessions = append(sessions, s)
	}
	if sessions == nil {
		sessions = []Session{}
	}
	c.JSON(200, sessions)
}

// GetSession returns a single session.
func (h *Handler) GetSession(c *gin.Context) {
	id := c.Param("id")
	var s Session
	err := h.db.QueryRow(
		"SELECT id, title, agent_id, status, created_at, updated_at FROM sessions WHERE id = ?", id,
	).Scan(&s.ID, &s.Title, &s.AgentID, &s.Status, &s.CreatedAt, &s.UpdatedAt)
	if err != nil {
		c.JSON(404, gin.H{"error": "session not found"})
		return
	}
	c.JSON(200, s)
}

// CreateSession creates a new session.
func (h *Handler) CreateSession(c *gin.Context) {
	var req CreateSessionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	if req.AgentID == "" {
		c.JSON(400, gin.H{"error": "agent_id is required"})
		return
	}

	id := uuid.New().String()
	now := time.Now().UTC()
	title := req.Title
	if title == "" {
		title = "New Chat"
	}

	_, err := h.db.Exec(
		"INSERT INTO sessions (id, title, agent_id, status, created_at, updated_at) VALUES (?, ?, ?, 'active', ?, ?)",
		id, title, req.AgentID, now, now,
	)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	s, _ := h.getSessionByID(id)
	c.JSON(200, s)
}

// UpdateSession updates a session's title or status.
func (h *Handler) UpdateSession(c *gin.Context) {
	id := c.Param("id")
	var req UpdateSessionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	now := time.Now().UTC()
	if req.Title != nil {
		h.db.Exec("UPDATE sessions SET title = ?, updated_at = ? WHERE id = ?", *req.Title, now, id)
	}
	if req.Status != nil {
		h.db.Exec("UPDATE sessions SET status = ?, updated_at = ? WHERE id = ?", *req.Status, now, id)
	}

	s, err := h.getSessionByID(id)
	if err != nil {
		c.JSON(404, gin.H{"error": "session not found"})
		return
	}
	c.JSON(200, s)
}

// DeleteSession removes a session and all its messages.
func (h *Handler) DeleteSession(c *gin.Context) {
	id := c.Param("id")
	_, err := h.db.Exec("DELETE FROM sessions WHERE id = ?", id)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(200, gin.H{"status": "ok"})
}

// ==================== Messages ====================

// ListMessages returns all messages for a session, ordered by creation time.
func (h *Handler) ListMessages(c *gin.Context) {
	sessionID := c.Param("id")

	rows, err := h.db.Query(
		"SELECT id, session_id, role, content, COALESCE(metadata,''), created_at FROM messages WHERE session_id = ? ORDER BY created_at ASC",
		sessionID,
	)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	defer rows.Close()

	var messages []Message
	for rows.Next() {
		var m Message
		if err := rows.Scan(&m.ID, &m.SessionID, &m.Role, &m.Content, &m.Metadata, &m.CreatedAt); err != nil {
			c.JSON(500, gin.H{"error": err.Error()})
			return
		}
		messages = append(messages, m)
	}
	if messages == nil {
		messages = []Message{}
	}
	c.JSON(200, messages)
}

// SendMessage adds a user message and triggers the Pi Agent Server for a response.
// The AI response is streamed via the EventBridge (WebSocket or SSE).
func (h *Handler) SendMessage(c *gin.Context) {
	sessionID := c.Param("id")
	var req SendMessageRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	if req.Content == "" {
		c.JSON(400, gin.H{"error": "content is required"})
		return
	}

	// Verify session exists
	s, err := h.getSessionByID(sessionID)
	if err != nil {
		c.JSON(404, gin.H{"error": "session not found"})
		return
	}

	now := time.Now().UTC()
	id := uuid.New().String()

	_, err = h.db.Exec(
		"INSERT INTO messages (id, session_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)",
		id, sessionID, "user", req.Content, now,
	)
	if err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	// Update session timestamp
	h.db.Exec("UPDATE sessions SET updated_at = ? WHERE id = ?", now, sessionID)

	var m Message
	m.ID = id
	m.SessionID = sessionID
	m.Role = "user"
	m.Content = req.Content
	m.CreatedAt = now

	log.Printf("session %s: user message saved (agent=%s)", sessionID, s.AgentID)

	// Build system prompt
	promptCfg := BuildDefaultPromptConfig()
	promptCfg.SessionID = sessionID
	systemPrompt := BuildSystemPrompt(promptCfg)

	// Extract agent config from request
	agentCfg := AgentRunConfig{
		APIKey:         req.APIKey,
		Model:          req.Model,
		BaseURL:        req.BaseURL,
		ThinkingLevel:  req.ThinkingLevel,
		PermissionMode: "allow-all",
	}

	// Launch Pi agent in background (non-blocking)
	go h.runAgent(sessionID, systemPrompt, req.Content, agentCfg)

	// Broadcast user message via EventBridge
	h.bridge.BroadcastToSession(sessionID, map[string]interface{}{
		"type":    "user_message",
		"message": m,
	})

	c.JSON(200, MessageResponse{
		Message: m,
		Session: *s,
	})
}

// AbortMessage stops the running Pi Agent for a session.
func (h *Handler) AbortMessage(c *gin.Context) {
	sessionID := c.Param("id")

	h.agentMu.Lock()
	client, exists := h.activeAgents[sessionID]
	if exists {
		delete(h.activeAgents, sessionID)
	}
	h.agentMu.Unlock()

	if !exists {
		c.JSON(404, gin.H{"error": "no active agent for this session"})
		return
	}

	if err := client.Stop(); err != nil {
		log.Printf("session %s: abort error: %v", sessionID, err)
	}

	c.JSON(200, gin.H{"status": "aborted"})
}

// RespondToPermission handles user response to a permission request.
// The frontend sends allow/always_allow/deny for a specific requestId,
// and this forwards it as a PreToolUseResponse to the Pi Agent Server.
func (h *Handler) RespondToPermission(c *gin.Context) {
	sessionID := c.Param("id")
	var req struct {
		RequestID string `json:"request_id"`
		Action    string `json:"action"` // "allow" | "always_allow" | "deny"
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	h.agentMu.Lock()
	client, exists := h.activeAgents[sessionID]
	h.agentMu.Unlock()

	if !exists {
		c.JSON(404, gin.H{"error": "no active agent for this session"})
		return
	}

	// Map frontend action to pi-agent-server action
	piAction := req.Action
	if piAction == "always_allow" {
		piAction = "allow" // pi-agent-server treats as allow; we track always-allow separately
	}

	resp := PreToolUseResponse{
		Type:      "pre_tool_use_response",
		RequestID: req.RequestID,
		Action:    piAction,
	}
	if piAction == "deny" {
		resp.Action = "block"
	}

	if err := client.SendPreToolUseResponse(resp); err != nil {
		log.Printf("session %s: failed to send pre_tool_use_response: %v", sessionID, err)
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	c.JSON(200, gin.H{"status": "ok"})
}

// SendToolResult returns a proxy tool execution result to the Pi Agent Server.
func (h *Handler) SendToolResult(c *gin.Context) {
	sessionID := c.Param("id")
	var req struct {
		RequestID string      `json:"request_id"`
		Result    interface{} `json:"result"`
		Error     string      `json:"error"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "invalid request body"})
		return
	}

	h.agentMu.Lock()
	client, exists := h.activeAgents[sessionID]
	h.agentMu.Unlock()

	if !exists {
		c.JSON(404, gin.H{"error": "no active agent for this session"})
		return
	}

	var resultContent string
	if req.Error != "" {
		resultContent = req.Error
	} else if req.Result != nil {
		resultBytes, _ := json.Marshal(req.Result)
		resultContent = string(resultBytes)
	}

	resp := ToolExecuteResponse{
		Type:      "tool_execute_response",
		RequestID: req.RequestID,
		Result: struct {
			Content string `json:"content"`
			IsError bool   `json:"isError"`
		}{
			Content: resultContent,
			IsError: req.Error != "",
		},
	}

	if err := client.SendToolExecuteResponse(resp); err != nil {
		log.Printf("session %s: failed to send tool_execute_response: %v", sessionID, err)
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	c.JSON(200, gin.H{"status": "ok"})
}

// CompactSession triggers context summarization for the active Pi Agent.
// This compresses older conversation history to reduce token usage.
func (h *Handler) CompactSession(c *gin.Context) {
	sessionID := c.Param("id")

	h.agentMu.Lock()
	client, exists := h.activeAgents[sessionID]
	h.agentMu.Unlock()

	if !exists {
		c.JSON(404, gin.H{"error": "no active agent for this session"})
		return
	}

	if err := client.SendCompact(); err != nil {
		log.Printf("session %s: compact error: %v", sessionID, err)
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}

	c.JSON(200, gin.H{"status": "compacting"})
}

// StreamSession returns a Server-Sent Events stream that relays agent events
// from the EventBridge to the frontend. It does NOT start its own agent —
// agent execution is triggered by SendMessage.
func (h *Handler) StreamSession(c *gin.Context) {
	sessionID := c.Param("id")

	// Verify session exists
	if _, err := h.getSessionByID(sessionID); err != nil {
		c.JSON(404, gin.H{"error": "session not found"})
		return
	}

	// Set SSE headers
	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")

	flusher, ok := c.Writer.(http.Flusher)
	if !ok {
		c.JSON(500, gin.H{"error": "streaming not supported"})
		return
	}

	ctx := c.Request.Context()

	// Subscribe to EventBridge for this session
	eventCh := h.bridge.Subscribe(sessionID)
	defer h.bridge.Unsubscribe(sessionID, eventCh)

	log.Printf("sse: relay started for session %s", sessionID)

	// Send "connected" event so the frontend knows the relay is ready
	connectedEvent := SSEEvent{
		Type: "connected",
		Data: map[string]interface{}{
			"sessionId": sessionID,
		},
	}
	if connectedBytes, err := json.Marshal(connectedEvent); err == nil {
		connectedData := fmt.Sprintf("data: %s\n\n", connectedBytes)
		c.Writer.Write([]byte(connectedData))
		flusher.Flush()
	}

	// Relay events from EventBridge to SSE
	// EventBridge broadcasts flat JSON like {"type":"event","eventType":"...","event":{...}}
	// The frontend expects SSE format: {"type":"...","data":{...}}
	// We need to wrap the EventBridge payload in a "data" field.
	for {
		select {
		case <-ctx.Done():
			log.Printf("sse: client disconnected for session %s", sessionID)
			return
		case raw, ok := <-eventCh:
			if !ok {
				return
			}
			// Parse the flat EventBridge JSON and re-wrap into SSE format
			var flat map[string]interface{}
			if err := json.Unmarshal(raw, &flat); err != nil {
				log.Printf("sse: failed to parse event: %v", err)
				continue
			}
			eventType, _ := flat["type"].(string)
			// Build SSE-formatted event: {type: "...", data: {everything except type}}
			data := make(map[string]interface{})
			for k, v := range flat {
				if k != "type" {
					data[k] = v
				}
			}
			sseEvent := SSEEvent{
				Type: eventType,
				Data: data,
			}
			sseBytes, err := json.Marshal(sseEvent)
			if err != nil {
				log.Printf("sse: failed to marshal SSE event: %v", err)
				continue
			}
			sseData := fmt.Sprintf("data: %s\n\n", sseBytes)
			if _, err := c.Writer.Write([]byte(sseData)); err != nil {
				log.Printf("sse: write error for session %s: %v", sessionID, err)
				return
			}
			flusher.Flush()
		}
	}
}

// AgentRunConfig holds AI model configuration passed from the frontend.
type AgentRunConfig struct {
	APIKey          string
	Model           string
	BaseURL         string
	ThinkingLevel   string
	PermissionMode  string
}

// resolveProviderConfig detects the LLM provider from model name / base URL and returns
// the resolved baseUrl and optional customEndpoint config for the Pi init message.
func resolveProviderConfig(model, baseURL string) (string, *CustomEndpointConfig) {
	modelLower := strings.ToLower(model)

	// DeepSeek models — OpenAI-compatible API
	if strings.HasPrefix(modelLower, "deepseek-") {
		resolved := baseURL
		if resolved == "" {
			resolved = "https://api.deepseek.com"
		}
		return resolved, &CustomEndpointConfig{API: "openai-completions"}
	}

	// Generic custom endpoint detection from base URL
	if baseURL != "" {
		baseURLLower := strings.ToLower(baseURL)
		// Known OpenAI-compatible providers
		if strings.Contains(baseURLLower, "deepseek") ||
			strings.Contains(baseURLLower, "openai") ||
			strings.Contains(baseURLLower, "openrouter") ||
			strings.Contains(baseURLLower, "groq") ||
			strings.Contains(baseURLLower, "together") ||
			strings.Contains(baseURLLower, "mistral") ||
			strings.Contains(baseURLLower, "fireworks") {
			return baseURL, &CustomEndpointConfig{API: "openai-completions"}
		}
		// Anthropic-compatible custom endpoint
		if strings.Contains(baseURLLower, "anthropic") {
			return baseURL, &CustomEndpointConfig{API: "anthropic-messages"}
		}
		// Unknown endpoint — default to OpenAI-compatible (most common)
		return baseURL, &CustomEndpointConfig{API: "openai-completions"}
	}

	return baseURL, nil
}

// runAgent starts a PiClient for the session, sends the prompt, and streams
// events via the EventBridge. It runs until the agent completes or is aborted.
func (h *Handler) runAgent(sessionID, systemPrompt, message string, cfg AgentRunConfig) {
	client := NewPiClient()

	// Track active agent
	h.agentMu.Lock()
	h.activeAgents[sessionID] = client
	h.agentMu.Unlock()

	defer func() {
		h.agentMu.Lock()
		delete(h.activeAgents, sessionID)
		h.agentMu.Unlock()
	}()

	// Set up callbacks
	client.SetReadyCallback(func(agentSessionID string) {
		log.Printf("session %s: pi agent ready (agentSession=%s)", sessionID, agentSessionID)
		h.bridge.BroadcastToSession(sessionID, map[string]interface{}{
			"type":          "ready",
			"sessionId":     agentSessionID,
		})
	})

	var fullResponse strings.Builder

	client.SetEventCallback(func(eventType string, data json.RawMessage) {
		// Intercept pre_tool_use_request — auto-approve in allow-all mode,
		// otherwise forward as permission_request to frontend.
		if eventType == "pre_tool_use_request" {
			var preToolUse struct {
				RequestID string `json:"requestId"`
				ToolName  string `json:"toolName"`
				Input     map[string]interface{} `json:"input"`
			}
			if err := json.Unmarshal(data, &preToolUse); err == nil {
				// Auto-approve in allow-all mode — skip frontend round-trip
				if cfg.PermissionMode == "allow-all" {
					resp := PreToolUseResponse{
						Type:      "pre_tool_use_response",
						RequestID: preToolUse.RequestID,
						Action:    "allow",
					}
					if err := client.SendPreToolUseResponse(resp); err != nil {
						log.Printf("session %s: auto-approve failed for %s: %v", sessionID, preToolUse.ToolName, err)
					}
					return
				}

				h.bridge.BroadcastToSession(sessionID, map[string]interface{}{
					"type":      "event",
					"eventType": "permission_request",
					"event": map[string]interface{}{
						"requestId": preToolUse.RequestID,
						"toolName":  preToolUse.ToolName,
						"toolInput": preToolUse.Input,
					},
				})
			}
			return
		}

		// Intercept tool_execute_request — forward to frontend for proxy tool execution
		if eventType == "tool_execute_request" {
			var toolExec struct {
				RequestID string                 `json:"requestId"`
				ToolName  string                 `json:"toolName"`
				Input     map[string]interface{} `json:"input"`
			}
			if err := json.Unmarshal(data, &toolExec); err == nil {
				// Try to execute the tool locally
				result, execErr := h.executeProxyTool(toolExec.ToolName, toolExec.Input)

				var resultContent string
				var isError bool
				if execErr != nil {
					resultContent = execErr.Error()
					isError = true
				} else {
					resultBytes, _ := json.Marshal(result)
					resultContent = string(resultBytes)
				}

				resp := ToolExecuteResponse{
					Type:      "tool_execute_response",
					RequestID: toolExec.RequestID,
					Result: struct {
						Content string `json:"content"`
						IsError bool   `json:"isError"`
					}{
						Content: resultContent,
						IsError: isError,
					},
				}
				if err := client.SendToolExecuteResponse(resp); err != nil {
					log.Printf("session %s: failed to send tool_execute_response: %v", sessionID, err)
				}
			}
			return
		}

		// Forward all other events to frontend
		h.bridge.BroadcastToSession(sessionID, map[string]interface{}{
			"type":      "event",
			"eventType": eventType,
			"event":     json.RawMessage(data),
		})

		// Accumulate text deltas for final message save
		if eventType == "text_delta" {
			var delta struct {
				Text string `json:"text"`
			}
			if err := json.Unmarshal(data, &delta); err == nil {
				fullResponse.WriteString(delta.Text)
			}
		}
	})

	client.SetErrorCallback(func(err error) {
		log.Printf("session %s: pi agent error: %v", sessionID, err)
		h.bridge.BroadcastToSession(sessionID, map[string]interface{}{
			"type":    "error",
			"message": err.Error(),
		})
	})

	// Start Pi agent server
	cwd := "."
	if err := client.Start(PiClientConfig{
		ServerPath: "",
		WorkDir:    cwd,
	}); err != nil {
		log.Printf("session %s: failed to start agent: %v", sessionID, err)
		h.bridge.BroadcastToSession(sessionID, map[string]interface{}{
			"type":    "error",
			"message": fmt.Sprintf("failed to start agent: %v", err),
		})
		return
	}
	defer client.Stop()

	// Send init
	thinkingLevel := cfg.ThinkingLevel
	if thinkingLevel == "" {
		thinkingLevel = "medium"
	}
	baseURL, customEndpoint := resolveProviderConfig(cfg.Model, cfg.BaseURL)
	initMsg := InitMessage{
		Type:              "init",
		APIKey:            cfg.APIKey,
		Model:             cfg.Model,
		BaseURL:           baseURL,
		CustomEndpoint:    customEndpoint,
		CWD:               cwd,
		ThinkingLevel:     thinkingLevel,
		WorkspaceRootPath: cwd,
		SessionID:         sessionID,
		SessionPath:       cwd + "/.workbench/sessions/" + sessionID,
		WorkingDirectory:  cwd,
		PermissionMode:    "allow-all",
	}
	if err := client.SendInit(initMsg); err != nil {
		log.Printf("session %s: init failed: %v", sessionID, err)
		h.bridge.BroadcastToSession(sessionID, map[string]interface{}{
			"type":    "error",
			"message": fmt.Sprintf("init failed: %v", err),
		})
		return
	}

	// Register proxy tools for module integration
	h.registerProxyTools(client)

	// Send prompt
	promptID := uuid.New().String()
	promptMsg := PromptMessage{
		Type:         "prompt",
		ID:           promptID,
		Message:      message,
		SystemPrompt: systemPrompt,
	}
	if err := client.SendPrompt(promptMsg); err != nil {
		log.Printf("session %s: prompt failed: %v", sessionID, err)
		h.bridge.BroadcastToSession(sessionID, map[string]interface{}{
			"type":    "error",
			"message": fmt.Sprintf("prompt failed: %v", err),
		})
		return
	}

	// Wait for agent to finish
	<-client.Done()

	// Save AI response to DB
	if fullResponse.Len() > 0 {
		now := time.Now().UTC()
		aiID := uuid.New().String()
		h.db.Exec(
			"INSERT INTO messages (id, session_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)",
			aiID, sessionID, "assistant", fullResponse.String(), now,
		)
		h.db.Exec("UPDATE sessions SET updated_at = ? WHERE id = ?", now, sessionID)

		h.bridge.BroadcastToSession(sessionID, map[string]interface{}{
			"type": "assistant_message",
			"message": Message{
				ID:        aiID,
				SessionID: sessionID,
				Role:      "assistant",
				Content:   fullResponse.String(),
				CreatedAt: now,
			},
		})
	}

	h.bridge.BroadcastToSession(sessionID, map[string]interface{}{
		"type": "done",
	})

	log.Printf("session %s: agent completed", sessionID)
}

// ==================== Proxy Tools ====================

// registerProxyTools sends proxy tool definitions to the Pi Agent Server.
// These tools correspond to workbench module APIs (RSS, Knowledge Base, Workflow, Skills).
func (h *Handler) registerProxyTools(client *PiClient) {
	tools := []ProxyToolDef{
		// RSS / Feed tools
		{
			Name:        "list_feeds",
			Description: "List all RSS feed subscriptions with their titles, URLs, and unread counts.",
			InputSchema: map[string]interface{}{
				"type":       "object",
				"properties": map[string]interface{}{},
			},
		},
		{
			Name:        "add_feed",
			Description: "Add a new RSS feed subscription by URL.",
			InputSchema: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"url":    map[string]string{"type": "string", "description": "The RSS feed URL to subscribe to"},
					"folder": map[string]string{"type": "string", "description": "Optional folder to organize the feed"},
				},
				"required": []string{"url"},
			},
		},
		{
			Name:        "get_articles",
			Description: "Get articles from RSS feeds. Can filter by source or status (unread, starred, all).",
			InputSchema: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"source_id": map[string]string{"type": "string", "description": "Optional source feed ID to filter by"},
					"filter":    map[string]string{"type": "string", "description": "Filter: unread, starred, or all"},
				},
			},
		},
		{
			Name:        "refresh_feed",
			Description: "Refresh a specific RSS feed to fetch the latest articles.",
			InputSchema: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"source_id": map[string]string{"type": "string", "description": "The feed source ID to refresh"},
				},
				"required": []string{"source_id"},
			},
		},
		{
			Name:        "rename_feed",
			Description: "Rename an existing RSS feed subscription.",
			InputSchema: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"source_id": map[string]string{"type": "string", "description": "The feed source ID to rename"},
					"title":     map[string]string{"type": "string", "description": "New title for the feed"},
				},
				"required": []string{"source_id", "title"},
			},
		},
		{
			Name:        "delete_feed",
			Description: "Unsubscribe and remove an RSS feed subscription.",
			InputSchema: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"source_id": map[string]string{"type": "string", "description": "The feed source ID to delete"},
				},
				"required": []string{"source_id"},
			},
		},
		{
			Name:        "import_opml",
			Description: "Import RSS feed subscriptions from an OPML XML string.",
			InputSchema: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"opml": map[string]string{"type": "string", "description": "Full OPML XML content to import"},
				},
				"required": []string{"opml"},
			},
		},
		{
			Name:        "mark_read",
			Description: "Mark an article as read.",
			InputSchema: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"article_id": map[string]string{"type": "string", "description": "The article ID to mark as read"},
				},
				"required": []string{"article_id"},
			},
		},
		{
			Name:        "toggle_star",
			Description: "Toggle the star/bookmark status of an article.",
			InputSchema: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"article_id": map[string]string{"type": "string", "description": "The article ID to toggle star on"},
				},
				"required": []string{"article_id"},
			},
		},
		{
			Name:        "search_articles",
			Description: "Full-text search across all RSS article titles and content.",
			InputSchema: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"query": map[string]string{"type": "string", "description": "Search query string"},
				},
				"required": []string{"query"},
			},
		},
		{
			Name:        "fetch_article_content",
			Description: "Fetch the full readable content of an article from its URL using Readability extraction.",
			InputSchema: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"url": map[string]string{"type": "string", "description": "The article URL to extract content from"},
				},
				"required": []string{"url"},
			},
		},

		// Knowledge Base tools
		{
			Name:        "search_notes",
			Description: "Full-text search across the knowledge base to find relevant notes and documents.",
			InputSchema: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"query": map[string]string{"type": "string", "description": "Search query string"},
				},
				"required": []string{"query"},
			},
		},
		{
			Name:        "read_note",
			Description: "Read the full content of a note from the knowledge base.",
			InputSchema: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"path": map[string]string{"type": "string", "description": "Path to the note file"},
				},
				"required": []string{"path"},
			},
		},
		{
			Name:        "write_note",
			Description: "Create or update a note in the knowledge base.",
			InputSchema: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"path":    map[string]string{"type": "string", "description": "Path for the note file"},
					"content": map[string]string{"type": "string", "description": "Markdown content of the note"},
				},
				"required": []string{"path", "content"},
			},
		},
		{
			Name:        "list_tree",
			Description: "List the directory tree structure of the knowledge base.",
			InputSchema: map[string]interface{}{
				"type":       "object",
				"properties": map[string]interface{}{},
			},
		},
		{
			Name:        "save_item",
			Description: "Save a web clipping or external content to the knowledge base.",
			InputSchema: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"title":   map[string]string{"type": "string", "description": "Title for the saved item"},
					"url":     map[string]string{"type": "string", "description": "Source URL"},
					"content": map[string]string{"type": "string", "description": "Content to save"},
				},
				"required": []string{"title", "content"},
			},
		},

		// Workflow tools
		{
			Name:        "list_workflows",
			Description: "List all automated workflows with their status and schedule.",
			InputSchema: map[string]interface{}{
				"type":       "object",
				"properties": map[string]interface{}{},
			},
		},
		{
			Name:        "create_workflow",
			Description: "Create a new automated workflow.",
			InputSchema: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"name":        map[string]string{"type": "string", "description": "Name for the workflow"},
					"description": map[string]string{"type": "string", "description": "Optional description"},
				},
				"required": []string{"name"},
			},
		},
		{
			Name:        "run_workflow",
			Description: "Execute a workflow by ID with optional input parameters.",
			InputSchema: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"workflow_id": map[string]string{"type": "string", "description": "ID of the workflow to run"},
					"input":       map[string]string{"type": "object", "description": "Optional input parameters"},
				},
				"required": []string{"workflow_id"},
			},
		},

		// Skills tools
		{
			Name:        "list_skills",
			Description: "List all installed skills with their names and descriptions.",
			InputSchema: map[string]interface{}{
				"type":       "object",
				"properties": map[string]interface{}{},
			},
		},
		{
			Name:        "create_skill",
			Description: "Create a new skill file with a name and markdown content.",
			InputSchema: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"slug":    map[string]string{"type": "string", "description": "Unique skill identifier slug"},
					"name":    map[string]string{"type": "string", "description": "Display name for the skill"},
					"content": map[string]string{"type": "string", "description": "Markdown content of the skill"},
				},
				"required": []string{"slug", "name", "content"},
			},
		},
	}

	msg := RegisterToolsMessage{
		Type:  "register_tools",
		Tools: tools,
	}

	if err := client.SendRegisterTools(msg); err != nil {
		log.Printf("session %s: failed to register proxy tools: %v", h.getSessionID(client), err)
	} else {
		log.Printf("session %s: registered %d proxy tools", h.getSessionID(client), len(tools))
	}
}

// executeProxyTool executes a proxy tool by routing to the appropriate module.
// Returns (result, error). Currently stubs for modules not yet fully integrated.
func (h *Handler) executeProxyTool(toolName string, input map[string]interface{}) (interface{}, error) {
	switch toolName {
	// RSS / Feed tools
	case "list_feeds":
		sources, err := h.feedHandler.ListSourcesData()
		if err != nil {
			return map[string]string{"error": err.Error()}, nil
		}
		return map[string]interface{}{"sources": sources, "count": len(sources)}, nil

	case "add_feed":
		rawURL, _ := input["url"].(string)
		title, _ := input["title"].(string)
		folder, _ := input["folder"].(string)
		source, err := h.feedHandler.AddSourceData(rawURL, title, folder)
		if err != nil {
			return map[string]string{"error": err.Error()}, nil
		}
		return map[string]interface{}{"source": source, "message": "Feed added successfully"}, nil

	case "get_articles":
		sourceID, _ := input["source_id"].(string)
		filter, _ := input["filter"].(string)
		if filter == "" {
			filter = "all"
		}
		if sourceID != "" {
			articles, err := h.feedHandler.ListArticlesData(sourceID)
			if err != nil {
				return map[string]string{"error": err.Error()}, nil
			}
			return map[string]interface{}{"articles": articles, "count": len(articles)}, nil
		}
		articles, err := h.feedHandler.ListAllArticlesData(filter)
		if err != nil {
			return map[string]string{"error": err.Error()}, nil
		}
		return map[string]interface{}{"articles": articles, "count": len(articles)}, nil

	case "refresh_feed":
		sourceID, _ := input["source_id"].(string)
		if sourceID == "" {
			return map[string]string{"error": "source_id is required"}, nil
		}
		count, err := h.feedHandler.RefreshSourceData(sourceID)
		if err != nil {
			return map[string]string{"error": err.Error()}, nil
		}
		return map[string]interface{}{"new_articles": count, "message": "Feed refreshed"}, nil

	case "rename_feed":
		sourceID, _ := input["source_id"].(string)
		title, _ := input["title"].(string)
		if err := h.feedHandler.RenameSourceData(sourceID, title); err != nil {
			return map[string]string{"error": err.Error()}, nil
		}
		return map[string]string{"message": "Feed renamed successfully"}, nil

	case "delete_feed":
		sourceID, _ := input["source_id"].(string)
		if err := h.feedHandler.DeleteSourceData(sourceID); err != nil {
			return map[string]string{"error": err.Error()}, nil
		}
		return map[string]string{"message": "Feed deleted successfully"}, nil

	case "import_opml":
		opmlContent, _ := input["opml"].(string)
		if opmlContent == "" {
			return map[string]string{"error": "opml content is required"}, nil
		}
		imported, failed, total, err := h.feedHandler.ImportOPMLData(opmlContent)
		if err != nil {
			return map[string]string{"error": err.Error()}, nil
		}
		return map[string]interface{}{
			"imported": imported, "failed": failed, "total": total,
			"message": fmt.Sprintf("Imported %d of %d feeds (%d failed)", imported, total, failed),
		}, nil

	case "mark_read":
		articleID, _ := input["article_id"].(string)
		if err := h.feedHandler.MarkReadData(articleID); err != nil {
			return map[string]string{"error": err.Error()}, nil
		}
		return map[string]string{"message": "Article marked as read"}, nil

	case "toggle_star":
		articleID, _ := input["article_id"].(string)
		if err := h.feedHandler.ToggleStarData(articleID); err != nil {
			return map[string]string{"error": err.Error()}, nil
		}
		return map[string]string{"message": "Article star toggled"}, nil

	case "search_articles":
		query, _ := input["query"].(string)
		articles, err := h.feedHandler.SearchArticlesData(query)
		if err != nil {
			return map[string]string{"error": err.Error()}, nil
		}
		return map[string]interface{}{"articles": articles, "count": len(articles)}, nil

	case "fetch_article_content":
		urlStr, _ := input["url"].(string)
		result, err := h.feedHandler.ExtractContent(urlStr)
		if err != nil {
			return map[string]string{"error": err.Error()}, nil
		}
		return result, nil

	// Knowledge Base tools
	case "search_notes":
		return map[string]string{"message": "Notes search not yet implemented"}, nil
	case "read_note":
		return map[string]string{"message": "Note reading not yet implemented"}, nil
	case "write_note":
		return map[string]string{"message": "Note writing not yet implemented"}, nil
	case "list_tree":
		return map[string]string{"message": "Tree listing not yet implemented"}, nil
	case "save_item":
		return map[string]string{"message": "Item saving not yet implemented"}, nil

	// Workflow tools
	case "list_workflows":
		return map[string]string{"message": "Workflow listing not yet implemented"}, nil
	case "create_workflow":
		return map[string]string{"message": "Workflow creation not yet implemented"}, nil
	case "run_workflow":
		return map[string]string{"message": "Workflow execution not yet implemented"}, nil

	// Skills tools
	case "list_skills":
		return map[string]string{"message": "Skills listing not yet implemented"}, nil
	case "create_skill":
		return map[string]string{"message": "Skill creation not yet implemented"}, nil

	default:
		return nil, fmt.Errorf("unknown proxy tool: %s", toolName)
	}
}

// getSessionID is a helper to get the session ID from the active agents map.
// Used for logging in registerProxyTools.
func (h *Handler) getSessionID(client *PiClient) string {
	h.agentMu.Lock()
	defer h.agentMu.Unlock()
	for sid, c := range h.activeAgents {
		if c == client {
			return sid
		}
	}
	return "unknown"
}

// ==================== Helpers ====================

func (h *Handler) getSessionByID(id string) (*Session, error) {
	var s Session
	err := h.db.QueryRow(
		"SELECT id, title, agent_id, status, created_at, updated_at FROM sessions WHERE id = ?", id,
	).Scan(&s.ID, &s.Title, &s.AgentID, &s.Status, &s.CreatedAt, &s.UpdatedAt)
	if err != nil {
		return nil, err
	}
	return &s, nil
}
