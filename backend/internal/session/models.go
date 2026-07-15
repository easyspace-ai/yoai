package session

import "time"

// Session represents a conversation session with an agent.
type Session struct {
	ID        string    `json:"id"`
	Title     string    `json:"title"`
	AgentID   string    `json:"agent_id"`
	Status    string    `json:"status"` // "active" | "archived"
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

// Message represents a single message in a session.
type Message struct {
	ID        string    `json:"id"`
	SessionID string    `json:"session_id"`
	Role      string    `json:"role"` // "user" | "assistant" | "system" | "tool"
	Content   string    `json:"content"`
	Metadata  string    `json:"metadata,omitempty"`
	CreatedAt time.Time `json:"created_at"`
}

// --- Request / Response types ---

type CreateSessionRequest struct {
	Title   string `json:"title,omitempty"`
	AgentID string `json:"agent_id"`
}

type UpdateSessionRequest struct {
	Title  *string `json:"title,omitempty"`
	Status *string `json:"status,omitempty"`
}

type SendMessageRequest struct {
	Role          string `json:"role"`
	Content       string `json:"content"`
	APIKey        string `json:"api_key,omitempty"`
	Model         string `json:"model,omitempty"`
	BaseURL       string `json:"base_url,omitempty"`
	ThinkingLevel string `json:"thinking_level,omitempty"`
}

type MessageResponse struct {
	Message  Message `json:"message"`
	Session  Session `json:"session"`
}
