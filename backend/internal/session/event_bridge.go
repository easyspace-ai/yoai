package session

import (
	"encoding/json"
	"log"
	"net/http"
	"sync"

	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"
)

var wsUpgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin: func(r *http.Request) bool {
		return true
	},
}

// EventBridge manages WebSocket connections for session event streaming.
type EventBridge struct {
	mu       sync.RWMutex
	sessions map[string]map[*wsClient]bool // sessionID -> connected clients

	// In-memory subscribers (used by SSE relay)
	subscribers   map[string][]chan []byte
	subscribersMu sync.Mutex
}

// wsClient represents a single WebSocket connection.
type wsClient struct {
	conn      *websocket.Conn
	send      chan []byte
	sessionID string
}

// NewEventBridge creates a new event bridge.
func NewEventBridge() *EventBridge {
	return &EventBridge{
		sessions:    make(map[string]map[*wsClient]bool),
		subscribers: make(map[string][]chan []byte),
	}
}

// ServeWS handles WebSocket upgrade for a session.
func (eb *EventBridge) ServeWS(c *gin.Context) {
	sessionID := c.Param("id")
	if sessionID == "" {
		c.JSON(400, gin.H{"error": "session id required"})
		return
	}

	conn, err := wsUpgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		log.Printf("ws upgrade error: %v", err)
		return
	}

	client := &wsClient{
		conn:      conn,
		send:      make(chan []byte, 256),
		sessionID: sessionID,
	}

	eb.mu.Lock()
	if eb.sessions[sessionID] == nil {
		eb.sessions[sessionID] = make(map[*wsClient]bool)
	}
	eb.sessions[sessionID][client] = true
	eb.mu.Unlock()

	log.Printf("ws client connected to session %s (total: %d)", sessionID, len(eb.sessions[sessionID]))

	go client.writePump()
	go client.readPump(eb)
}

// BroadcastToSession sends a message to all clients subscribed to a session.
func (eb *EventBridge) BroadcastToSession(sessionID string, event interface{}) {
	data, err := json.Marshal(event)
	if err != nil {
		log.Printf("event bridge: marshal error: %v", err)
		return
	}

	// Send to WebSocket clients
	eb.mu.RLock()
	for client := range eb.sessions[sessionID] {
		select {
		case client.send <- data:
		default:
			// Client buffer full, drop
			log.Printf("event bridge: client buffer full for session %s", sessionID)
		}
	}
	eb.mu.RUnlock()

	// Send to in-memory subscribers (SSE relay)
	eb.subscribersMu.Lock()
	for _, ch := range eb.subscribers[sessionID] {
		select {
		case ch <- data:
		default:
			// Subscriber buffer full, drop
		}
	}
	eb.subscribersMu.Unlock()
}

// Subscribe returns a channel that receives broadcast events for a session.
// The caller MUST call Unsubscribe when done to avoid leaking goroutines.
func (eb *EventBridge) Subscribe(sessionID string) chan []byte {
	ch := make(chan []byte, 256)
	eb.subscribersMu.Lock()
	eb.subscribers[sessionID] = append(eb.subscribers[sessionID], ch)
	eb.subscribersMu.Unlock()
	return ch
}

// Unsubscribe removes a subscriber channel.
func (eb *EventBridge) Unsubscribe(sessionID string, ch chan []byte) {
	eb.subscribersMu.Lock()
	defer eb.subscribersMu.Unlock()
	subs := eb.subscribers[sessionID]
	for i, sub := range subs {
		if sub == ch {
			eb.subscribers[sessionID] = append(subs[:i], subs[i+1:]...)
			break
		}
	}
}

// removeClient removes a client from tracking.
func (eb *EventBridge) removeClient(client *wsClient) {
	eb.mu.Lock()
	defer eb.mu.Unlock()

	if clients, ok := eb.sessions[client.sessionID]; ok {
		delete(clients, client)
		if len(clients) == 0 {
			delete(eb.sessions, client.sessionID)
		}
	}
}

// ==================== Client pumps ====================

func (c *wsClient) readPump(eb *EventBridge) {
	defer func() {
		eb.removeClient(c)
		c.conn.Close()
	}()

	for {
		_, message, err := c.conn.ReadMessage()
		if err != nil {
			break
		}
		// Handle client-to-server messages (e.g., ping, abort)
		log.Printf("ws client message: %s", message)
	}
}

func (c *wsClient) writePump() {
	defer c.conn.Close()

	for message := range c.send {
		if err := c.conn.WriteMessage(websocket.TextMessage, message); err != nil {
			break
		}
	}
}
