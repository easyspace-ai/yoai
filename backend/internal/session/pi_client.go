package session

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"os/exec"
	"sync"
	"time"
)

// PiClient manages a Pi Agent Server child process.
// Communication is via JSONL (line-delimited JSON) over stdin/stdout.
type PiClient struct {
	mu       sync.Mutex
	cmd      *exec.Cmd
	stdin    io.WriteCloser
	stdout   *bufio.Reader
	stderr   io.ReadCloser
	running  bool

	// Callbacks
	onEvent    func(eventType string, data json.RawMessage)
	onError    func(err error)
	onReady    func(sessionID string)

	// Response dispatcher
	pending   map[string]chan json.RawMessage
	pendingMu sync.Mutex
	requestID int

	done chan struct{}
}

// PiClientConfig holds configuration for the Pi Agent Server process.
type PiClientConfig struct {
	ServerPath string // Path to pi-agent-server dist/index.js
	WorkDir    string // Working directory for the agent
}

// NewPiClient creates a new PiClient (does not start the process).
func NewPiClient() *PiClient {
	return &PiClient{
		pending: make(map[string]chan json.RawMessage),
		done:    make(chan struct{}),
	}
}

// Start spawns the Pi Agent Server child process.
func (p *PiClient) Start(cfg PiClientConfig) error {
	p.mu.Lock()
	defer p.mu.Unlock()

	if p.running {
		return fmt.Errorf("pi client already running")
	}

	// Use bun to run the JS bundle
	serverPath := cfg.ServerPath
	if serverPath == "" {
		serverPath = "../packages/pi-agent-server/dist/index.js"
	}

	cmd := exec.Command("bun", "run", serverPath)
	cmd.Dir = cfg.WorkDir

	stdin, err := cmd.StdinPipe()
	if err != nil {
		return fmt.Errorf("create stdin pipe: %w", err)
	}

	stdout, err := cmd.StdoutPipe()
	if err != nil {
		stdin.Close()
		return fmt.Errorf("create stdout pipe: %w", err)
	}

	stderr, err := cmd.StderrPipe()
	if err != nil {
		stdin.Close()
		return fmt.Errorf("create stderr pipe: %w", err)
	}

	if err := cmd.Start(); err != nil {
		stdin.Close()
		return fmt.Errorf("start pi agent server: %w", err)
	}

	p.cmd = cmd
	p.stdin = stdin
	p.stdout = bufio.NewReader(stdout)
	p.stderr = stderr
	p.running = true
	p.done = make(chan struct{})

	// Read stdout in background
	go p.readLoop()

	// Read stderr for debug logs
	go p.readStderr()

	// Monitor process exit
	go func() {
		err := cmd.Wait()
		p.mu.Lock()
		p.running = false
		p.mu.Unlock()

		// Reject all pending
		p.pendingMu.Lock()
		for id, ch := range p.pending {
			close(ch)
			delete(p.pending, id)
		}
		p.pendingMu.Unlock()

		if err != nil && p.onError != nil {
			p.onError(fmt.Errorf("pi agent server exited: %w", err))
		}

		close(p.done)
	}()

	log.Printf("pi agent server started (pid=%d)", cmd.Process.Pid)
	return nil
}

// Stop terminates the child process.
func (p *PiClient) Stop() error {
	p.mu.Lock()
	defer p.mu.Unlock()

	if !p.running {
		return nil
	}

	// Send shutdown message
	p.sendRaw(map[string]string{"type": "shutdown"})

	// Give it a moment to clean up
	done := make(chan struct{})
	go func() {
		p.cmd.Wait()
		close(done)
	}()

	select {
	case <-done:
	case <-time.After(5 * time.Second):
		p.cmd.Process.Kill()
	}

	p.running = false
	return nil
}

// IsRunning returns whether the child process is alive.
func (p *PiClient) IsRunning() bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.running
}

// SendInit sends an init message to the Pi Agent Server.
func (p *PiClient) SendInit(msg InitMessage) error {
	return p.send(msg)
}

// SendPrompt sends a prompt message.
func (p *PiClient) SendPrompt(msg PromptMessage) error {
	return p.send(msg)
}

// SendAbort sends an abort signal.
func (p *PiClient) SendAbort() error {
	return p.sendRaw(map[string]string{"type": "abort"})
}

// SendCompact sends a compact request to summarize conversation history.
func (p *PiClient) SendCompact() error {
	return p.sendRaw(map[string]string{"type": "compact"})
}

// SendRegisterTools registers proxy tools with the agent.
func (p *PiClient) SendRegisterTools(msg RegisterToolsMessage) error {
	return p.send(msg)
}

// SendToolExecuteResponse sends a tool execution result back.
func (p *PiClient) SendToolExecuteResponse(msg ToolExecuteResponse) error {
	return p.send(msg)
}

// SendPreToolUseResponse responds to a pre-tool-use permission request.
func (p *PiClient) SendPreToolUseResponse(msg PreToolUseResponse) error {
	return p.send(msg)
}

// SetEventCallback registers the event handler.
func (p *PiClient) SetEventCallback(fn func(eventType string, data json.RawMessage)) {
	p.onEvent = fn
}

// SetErrorCallback registers the error handler.
func (p *PiClient) SetErrorCallback(fn func(err error)) {
	p.onError = fn
}

// SetReadyCallback registers the ready handler.
func (p *PiClient) SetReadyCallback(fn func(sessionID string)) {
	p.onReady = fn
}

// Done returns a channel that closes when the process exits.
func (p *PiClient) Done() <-chan struct{} {
	return p.done
}

// ==================== Internal ====================

func (p *PiClient) send(msg interface{}) error {
	data, err := json.Marshal(msg)
	if err != nil {
		return fmt.Errorf("marshal message: %w", err)
	}
	return p.sendRawBytes(data)
}

func (p *PiClient) sendRaw(msg interface{}) error {
	data, err := json.Marshal(msg)
	if err != nil {
		return err
	}
	return p.sendRawBytes(data)
}

func (p *PiClient) sendRawBytes(data []byte) error {
	p.mu.Lock()
	defer p.mu.Unlock()

	if !p.running || p.stdin == nil {
		return fmt.Errorf("pi client not running")
	}

	_, err := fmt.Fprintf(p.stdin, "%s\n", data)
	return err
}

func (p *PiClient) readLoop() {
	for {
		line, err := p.stdout.ReadString('\n')
		if err != nil {
			if err != io.EOF && p.onError != nil {
				p.onError(fmt.Errorf("stdout read error: %w", err))
			}
			return
		}

		if len(line) == 0 {
			continue
		}

		var msg struct {
			Type string          `json:"type"`
			Data json.RawMessage `json:"-"`
		}

		raw := json.RawMessage(line)
		if err := json.Unmarshal(raw, &msg.Type); err != nil {
			// Try as a full object
			var full map[string]json.RawMessage
			if err2 := json.Unmarshal(raw, &full); err2 != nil {
				log.Printf("pi-client: failed to parse message: %v", err2)
				continue
			}
			msg.Type = string(full["type"])
			msg.Data = raw
		} else {
			msg.Data = raw
		}

		// Remove quotes from string type
		if len(msg.Type) > 2 && msg.Type[0] == '"' {
			msg.Type = msg.Type[1 : len(msg.Type)-1]
		}

		switch msg.Type {
		case "ready":
			var ready struct {
				SessionID string `json:"sessionId"`
			}
			json.Unmarshal(raw, &ready)
			if p.onReady != nil {
				p.onReady(ready.SessionID)
			}

		case "event":
			var event struct {
				Event json.RawMessage `json:"event"`
			}
			if err := json.Unmarshal(raw, &event); err == nil && p.onEvent != nil {
				// Extract event type from nested event
				var eventType struct {
					Type string `json:"type"`
				}
				json.Unmarshal(event.Event, &eventType)
				p.onEvent(eventType.Type, event.Event)
			}

		case "error":
			var errMsg struct {
				Message string `json:"message"`
			}
			json.Unmarshal(raw, &errMsg)
			if p.onError != nil {
				p.onError(fmt.Errorf("pi agent error: %s", errMsg.Message))
			}

		// Proxy tool execution — forward to onEvent callback for handling
		// in the session handler (auto-approve or permission request).
		case "pre_tool_use_request", "tool_execute_request":
			if p.onEvent != nil {
				p.onEvent(msg.Type, raw)
			}

		default:
			log.Printf("pi-client: unknown message type: %s", msg.Type)
		}
	}
}

func (p *PiClient) readStderr() {
	scanner := bufio.NewScanner(p.stderr)
	for scanner.Scan() {
		log.Printf("pi-server: %s", scanner.Text())
	}
}

// ==================== Message Types ====================

// CustomEndpointConfig configures a custom API endpoint (e.g., DeepSeek, OpenRouter).
type CustomEndpointConfig struct {
	API            string `json:"api"`                      // "openai-completions" or "anthropic-messages"
	SupportsImages bool   `json:"supportsImages,omitempty"`
}

// InitMessage configures the Pi Agent Server.
type InitMessage struct {
	Type              string `json:"type"`                // "init"
	APIKey            string `json:"apiKey"`
	Model             string `json:"model"`
	CWD               string `json:"cwd"`
	ThinkingLevel     string `json:"thinkingLevel"`
	WorkspaceRootPath string `json:"workspaceRootPath"`
	SessionID         string `json:"sessionId"`
	SessionPath       string `json:"sessionPath"`
	WorkingDirectory  string `json:"workingDirectory"`
	PlansFolderPath   string `json:"plansFolderPath"`
	MiniModel         string `json:"miniModel,omitempty"`
	ProviderType      string `json:"providerType,omitempty"`
	BaseURL           string `json:"baseUrl,omitempty"`
	CustomEndpoint    *CustomEndpointConfig `json:"customEndpoint,omitempty"`
	PermissionMode    string `json:"permissionMode,omitempty"` // "safe" | "ask" | "allow-all"
	// Token Economy — reduce context usage (1:1 aligned with Craft)
	TokenEconomyEnabled                  bool `json:"tokenEconomyEnabled,omitempty"`
	TokenEconomyCompressToolDescriptions bool `json:"tokenEconomyCompressToolDescriptions,omitempty"`
	TokenEconomyCompressToolResults      bool `json:"tokenEconomyCompressToolResults,omitempty"`
	TokenEconomyConciseResponses         bool `json:"tokenEconomyConciseResponses,omitempty"`
}

// PromptMessage sends a user prompt to the agent.
type PromptMessage struct {
	Type         string `json:"type"`
	ID           string `json:"id"`
	Message      string `json:"message"`
	SystemPrompt string `json:"systemPrompt"`
}

// RegisterToolsMessage registers proxy tools with the agent.
type RegisterToolsMessage struct {
	Type  string         `json:"type"` // "register_tools"
	Tools []ProxyToolDef `json:"tools"`
}

// ProxyToolDef defines a proxy tool.
type ProxyToolDef struct {
	Name        string                 `json:"name"`
	Description string                 `json:"description"`
	InputSchema map[string]interface{} `json:"inputSchema"`
}

// ToolExecuteResponse sends a tool execution result back.
type ToolExecuteResponse struct {
	Type      string `json:"type"` // "tool_execute_response"
	RequestID string `json:"requestId"`
	Result    struct {
		Content string `json:"content"`
		IsError bool   `json:"isError"`
	} `json:"result"`
}

// PreToolUseResponse responds to a pre-tool-use permission request.
type PreToolUseResponse struct {
	Type      string `json:"type"` // "pre_tool_use_response"
	RequestID string `json:"requestId"`
	Action    string `json:"action"` // "allow" | "block" | "modify"
	Input     map[string]interface{} `json:"input,omitempty"`
	Reason    string `json:"reason,omitempty"`
}
