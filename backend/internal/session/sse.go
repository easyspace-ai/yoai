package session

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// SSEEvent represents a single SSE event sent to the frontend.
type SSEEvent struct {
	Type string      `json:"type"`
	Data interface{} `json:"data,omitempty"`
}

// SessionStreamConfig holds all settings needed to start a Pi agent stream.
type SessionStreamConfig struct {
	SessionID    string
	Model        string
	APIKey       string
	BaseURL      string
	ThinkingLevel string
	CWD          string
	// Token Economy
	TokenEconomyEnabled          bool
	TokenEconomyCompressToolDescriptions bool
	TokenEconomyCompressToolResults      bool
	TokenEconomyConciseResponses         bool
}

// StreamSessionHandler returns a Gin handler that starts an SSE stream.
// It creates a PiClient, sends init + prompt, and forwards events as SSE.
func StreamSessionHandler(config SessionStreamConfig, getSystemPrompt func() string, getMessage func() string) gin.HandlerFunc {
	return func(c *gin.Context) {
		// Set SSE headers
		c.Header("Content-Type", "text/event-stream")
		c.Header("Cache-Control", "no-cache")
		c.Header("Connection", "keep-alive")
		c.Header("X-Accel-Buffering", "no") // Disable nginx buffering

		flusher, ok := c.Writer.(http.Flusher)
		if !ok {
			c.JSON(500, gin.H{"error": "streaming not supported"})
			return
		}

		ctx := c.Request.Context()

		// Create and start PiClient
		client := NewPiClient()

		// Set up callbacks for event forwarding
		client.SetReadyCallback(func(sessionID string) {
			writeSSE(c.Writer, flusher, SSEEvent{
				Type: "ready",
				Data: map[string]string{"sessionId": sessionID},
			})
		})

		client.SetEventCallback(func(eventType string, data json.RawMessage) {
			// Forward the raw event to the frontend
			writeSSE(c.Writer, flusher, SSEEvent{
				Type: "event",
				Data: map[string]interface{}{
					"eventType": eventType,
					"event":     json.RawMessage(data),
				},
			})
		})

		client.SetErrorCallback(func(err error) {
			log.Printf("pi agent error: %v", err)
			writeSSE(c.Writer, flusher, SSEEvent{
				Type: "error",
				Data: map[string]string{"message": err.Error()},
			})
		})

		// Start the Pi agent server process
		if err := client.Start(PiClientConfig{
			ServerPath: "", // Use default path
			WorkDir:    config.CWD,
		}); err != nil {
			writeSSE(c.Writer, flusher, SSEEvent{
				Type: "error",
				Data: map[string]string{"message": fmt.Sprintf("failed to start agent: %v", err)},
			})
			return
		}
		defer client.Stop()

		// Send init message
		baseURL, customEndpoint := resolveProviderConfig(config.Model, config.BaseURL)
		initMsg := InitMessage{
			Type:              "init",
			APIKey:            config.APIKey,
			Model:             config.Model,
			BaseURL:           baseURL,
			CustomEndpoint:    customEndpoint,
			CWD:               config.CWD,
			ThinkingLevel:     config.ThinkingLevel,
			WorkspaceRootPath: config.CWD,
			SessionID:         config.SessionID,
			SessionPath:       config.CWD + "/.workbench/sessions/" + config.SessionID,
			WorkingDirectory:  config.CWD,
			PermissionMode:    "allow-all", // Phase 3: configurable
			TokenEconomyEnabled:                  config.TokenEconomyEnabled,
			TokenEconomyCompressToolDescriptions:  config.TokenEconomyCompressToolDescriptions,
			TokenEconomyCompressToolResults:       config.TokenEconomyCompressToolResults,
			TokenEconomyConciseResponses:          config.TokenEconomyConciseResponses,
		}
		if err := client.SendInit(initMsg); err != nil {
			writeSSE(c.Writer, flusher, SSEEvent{
				Type: "error",
				Data: map[string]string{"message": fmt.Sprintf("failed to init agent: %v", err)},
			})
			return
		}

		// Send prompt
		promptID := uuid.New().String()
		promptMsg := PromptMessage{
			Type:         "prompt",
			ID:           promptID,
			Message:      getMessage(),
			SystemPrompt: getSystemPrompt(),
		}
		if err := client.SendPrompt(promptMsg); err != nil {
			writeSSE(c.Writer, flusher, SSEEvent{
				Type: "error",
				Data: map[string]string{"message": fmt.Sprintf("failed to send prompt: %v", err)},
			})
			return
		}

		// Wait for context cancellation (client disconnect) or process exit
		select {
		case <-ctx.Done():
			log.Printf("sse: client disconnected for session %s", config.SessionID)
		case <-client.Done():
			log.Printf("sse: agent process exited for session %s", config.SessionID)
		}

		// Send final done event
		writeSSE(c.Writer, flusher, SSEEvent{
			Type: "done",
		})
	}
}

// writeSSE writes a single SSE event to the response writer.
func writeSSE(w http.ResponseWriter, flusher http.Flusher, event SSEEvent) {
	data, err := json.Marshal(event)
	if err != nil {
		log.Printf("sse: marshal error: %v", err)
		return
	}

	// SSE format: "data: <json>\n\n"
	sseData := fmt.Sprintf("data: %s\n\n", data)
	if _, err := w.Write([]byte(sseData)); err != nil {
		log.Printf("sse: write error: %v", err)
		return
	}
	flusher.Flush()
}

// ParseStreamConfigFromHeaders extracts session stream config from request
// headers or query parameters. In production, these come from the frontend
// which reads them from localStorage (settings store).
func ParseStreamConfigFromHeaders(c *gin.Context) SessionStreamConfig {
	// Read from query params (simpler for now; Phase 4: read from settings API)
	return SessionStreamConfig{
		SessionID:     c.Param("id"),
		Model:         firstNonEmpty(c.Query("model"), ""),
		APIKey:        firstNonEmpty(c.Query("api_key"), ""),
		BaseURL:       firstNonEmpty(c.Query("base_url"), ""),
		ThinkingLevel: firstNonEmpty(c.Query("thinking_level"), "medium"),
		CWD:           firstNonEmpty(c.Query("cwd"), "."),
		TokenEconomyEnabled:          c.Query("token_economy_enabled") == "true",
		TokenEconomyCompressToolDescriptions: c.Query("token_economy_compress_descriptions") != "false",
		TokenEconomyCompressToolResults:      c.Query("token_economy_compress_results") != "false",
		TokenEconomyConciseResponses:         c.Query("token_economy_concise_responses") != "false",
	}
}

// BuildStreamSystemPrompt builds the system prompt for an SSE stream session.
func BuildStreamSystemPrompt(cfg PromptConfig) string {
	return BuildSystemPrompt(cfg)
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}
