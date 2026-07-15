import { create } from "zustand";
import type { SSEEvent } from "@/lib/session-stream";
import { startStream } from "@/lib/session-stream";
import type { Session, ChatMessage } from "@/lib/api";
import { sessionApi } from "@/lib/api";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ActivityItem {
  id: string;
  type: "tool" | "intermediate" | "status" | "plan";
  status: "pending" | "running" | "completed" | "error";
  toolName?: string;
  toolInput?: Record<string, unknown>;
  toolResult?: string;
  intent?: string;
  displayName?: string;
  error?: string;
  elapsedSeconds?: number;
}

export type TurnStatus = "pending" | "tool_active" | "streaming" | "complete";

export interface Turn {
  id: string;
  status: TurnStatus;
  userMessage: ChatMessage;
  activities: ActivityItem[];
  /** Accumulated AI response text */
  responseText: string;
  /** Final assistant message (saved after completion) */
  assistantMessage: ChatMessage | null;
  /** Token usage info */
  usage?: { inputTokens: number; outputTokens: number };
}

/** Permission request from the agent (aligns with PermissionRequestData) */
export interface PendingPermission {
  requestId: string;
  toolName: string;
  toolInput: Record<string, unknown>;
  description?: string;
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export interface AgentProfile {
  id: string;
  name: string;
  icon: string;
}

export interface ChatStore {
  /** All sessions */
  sessions: Session[];
  /** Current session */
  currentSessionId: string | null;
  /** Messages for current session (raw from API) */
  messages: ChatMessage[];
  /** Derived turns (user + AI pairs) */
  turns: Turn[];
  /** Currently streaming turn */
  streamingTurn: Turn | null;
  isStreaming: boolean;
  loading: boolean;
  sessionsLoading: boolean;
  messagesLoading: boolean;
  error: string | null;

  // --- Agents ---
  agents: AgentProfile[];
  selectedAgentId: string;

  // --- Input ---
  inputValue: string;

  // --- Permission ---
  pendingPermission: PendingPermission | null;

  // --- Session CRUD ---
  fetchSessions: (status?: string) => Promise<void>;
  createSession: (agentId: string, title?: string) => Promise<Session | null>;
  switchSession: (id: string) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  updateSessionTitle: (id: string, title: string) => Promise<void>;

  // --- Agents ---
  loadAgents: () => Promise<void>;
  setSelectedAgent: (id: string) => void;

  // --- Messages ---
  sendMessage: (content: string) => Promise<void>;
  abortGeneration: () => Promise<void>;
  compactSession: () => Promise<void>;

  // --- Input ---
  setInputValue: (value: string) => void;

  // --- Permission ---
  respondToPermission: (requestId: string, action: "allow" | "always_allow" | "deny") => Promise<void>;
  clearPermission: () => void;

  // --- SSE event handling ---
  handleSSEEvent: (event: SSEEvent) => void;
  ensureSSEStream: () => void;
  startSSEStream: (url: string, abortSignal?: AbortSignal) => void;
  stopSSEStream: () => void;

  // --- Internal ---
  _setError: (error: string | null) => void;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildTurns(messages: ChatMessage[]): Turn[] {
  const turns: Turn[] = [];
  let currentTurn: Turn | null = null;

  for (const msg of messages) {
    if (msg.role === "user") {
      if (currentTurn) {
        currentTurn.status = "complete";
      }
      currentTurn = {
        id: `turn-${msg.id}`,
        status: "complete",
        userMessage: msg,
        activities: [],
        responseText: "",
        assistantMessage: null,
      };
      turns.push(currentTurn);
    } else if (msg.role === "assistant" && currentTurn) {
      currentTurn.responseText = msg.content;
      currentTurn.assistantMessage = msg;
      currentTurn.status = "complete";
    }
  }

  return turns;
}

function defaultAgentId(): string {
  // return first agent id or a sensible default
  // This will be resolved at runtime
  return "";
}

// ---------------------------------------------------------------------------
// Store implementation
// ---------------------------------------------------------------------------

export const useChatStore = create<ChatStore>((set, get) => {
  let stopStreamFn: (() => void) | null = null;

  return {
    sessions: [],
    currentSessionId: null,
    messages: [],
    turns: [],
    streamingTurn: null,
    isStreaming: false,
    loading: false,
    sessionsLoading: false,
    messagesLoading: false,
    error: null,
    agents: [],
    selectedAgentId: "",
    inputValue: "",
    pendingPermission: null,

    // --- Session CRUD ---

    fetchSessions: async (status) => {
      set({ sessionsLoading: true, error: null });
      try {
        const sessions = await sessionApi.listSessions(status);
        set({ sessions, sessionsLoading: false });
      } catch (err) {
        set({
          error: err instanceof Error ? err.message : "Failed to fetch sessions",
          loading: false,
        });
      }
    },

    createSession: async (agentId, title) => {
      set({ loading: true, error: null });
      try {
        const session = await sessionApi.createSession({
          agent_id: agentId,
          title,
        });
        set((s) => ({
          sessions: [session, ...s.sessions],
          currentSessionId: session.id,
          messages: [],
          turns: [],
          loading: false,
        }));
        return session;
      } catch (err) {
        set({
          error: err instanceof Error ? err.message : "Failed to create session",
          loading: false,
        });
        return null;
      }
    },

    switchSession: async (id) => {
      set({ messagesLoading: true, error: null, currentSessionId: id });
      try {
        const messages = await sessionApi.listMessages(id);
        set({
          messages,
          turns: buildTurns(messages),
          messagesLoading: false,
        });
      } catch (err) {
        set({
          error: err instanceof Error ? err.message : "Failed to load session",
          messagesLoading: false,
        });
      }
    },

    deleteSession: async (id) => {
      try {
        await sessionApi.deleteSession(id);
        set((s) => ({
          sessions: s.sessions.filter((se) => se.id !== id),
          currentSessionId:
            s.currentSessionId === id ? null : s.currentSessionId,
          messages: s.currentSessionId === id ? [] : s.messages,
          turns: s.currentSessionId === id ? [] : s.turns,
        }));
      } catch (err) {
        set({
          error: err instanceof Error ? err.message : "Failed to delete session",
        });
      }
    },

    updateSessionTitle: async (id, title) => {
      try {
        await sessionApi.updateSession(id, { title });
        set((s) => ({
          sessions: s.sessions.map((se) =>
            se.id === id ? { ...se, title } : se,
          ),
        }));
      } catch (err) {
        set({
          error: err instanceof Error ? err.message : "Failed to update session",
        });
      }
    },

    // --- Messages ---

    ensureSSEStream: () => {
      const { currentSessionId } = get();
      if (!currentSessionId) return;
      
      // Stop existing SSE stream
      if (stopStreamFn) {
        stopStreamFn();
        stopStreamFn = null;
      }
      
      const streamUrl = `/api/sessions/${currentSessionId}/stream`;
      stopStreamFn = startStream({
        url: streamUrl,
        onEvent: (event) => get().handleSSEEvent(event),
        onError: (error) => {
          set({ error: error.message, isStreaming: false });
        },
        onDone: () => {
          set({ isStreaming: false, streamingTurn: null });
        },
      });
    },

    sendMessage: async (content) => {
      const { currentSessionId } = get();
      if (!currentSessionId) return;

      set({ error: null });

      // 🔑 Critical: Start SSE stream BEFORE sending the message.
      // The backend sets up the EventBridge subscriber when the SSE
      // connection arrives. If we send the POST first, the agent events
      // would be broadcast before the subscriber exists → lost!
      get().ensureSSEStream();

      // Give the SSE fetch a moment to reach the backend and set up
      // the EventBridge subscriber (~50ms is plenty on localhost)
      await new Promise((resolve) => setTimeout(resolve, 80));

      // Optimistically add user message
      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        session_id: currentSessionId,
        role: "user",
        content,
        metadata: "",
        created_at: new Date().toISOString(),
      };

      const newTurn: Turn = {
        id: `turn-${userMsg.id}`,
        status: "pending",
        userMessage: userMsg,
        activities: [],
        responseText: "",
        assistantMessage: null,
      };

      set((s) => ({
        messages: [...s.messages, userMsg],
        turns: [...s.turns, newTurn],
        streamingTurn: newTurn,
        isStreaming: true,
      }));

      // Send via API (backend will trigger Pi agent with settings)
      try {
        // Read settings directly from localStorage to avoid circular import
        let agentConfig: {
          api_key?: string;
          model?: string;
          base_url?: string;
          thinking_level?: string;
        } = {};
        try {
          const raw = localStorage.getItem("workbench-settings");
          if (raw) {
            const settings = JSON.parse(raw);
            if (settings.piApiKey) agentConfig.api_key = settings.piApiKey;
            if (settings.piModel) agentConfig.model = settings.piModel;
            if (settings.piBaseUrl) agentConfig.base_url = settings.piBaseUrl;
            if (settings.piThinkingLevel) agentConfig.thinking_level = settings.piThinkingLevel;
          }
        } catch {
          // ignore parse errors
        }

        await sessionApi.sendMessage(currentSessionId, content, agentConfig);
        // The actual AI response comes via SSE
      } catch (err) {
        set({
          error: err instanceof Error ? err.message : "Failed to send message",
          isStreaming: false,
          streamingTurn: null,
        });
      }
    },

    abortGeneration: async () => {
      const { currentSessionId } = get();
      if (!currentSessionId) return;

      // Stop SSE stream
      if (stopStreamFn) {
        stopStreamFn();
        stopStreamFn = null;
      }

      // Tell backend to abort
      try {
        await sessionApi.abortMessage(currentSessionId);
      } catch {
        // ignore abort errors
      }

      set({ isStreaming: false, streamingTurn: null });
    },

    compactSession: async () => {
      const { currentSessionId } = get();
      if (!currentSessionId) return;

      try {
        await sessionApi.compactSession(currentSessionId);
      } catch (err) {
        console.error("Failed to compact session:", err);
      }
    },

    // --- SSE Events ---

    handleSSEEvent: (event: SSEEvent) => {
      const { streamingTurn, turns, messages } = get();

      switch (event.type) {
        case "connected": {
          console.log("SSE relay connected for session:", event.data?.sessionId);
          break;
        }

        case "ready": {
          const sessionId = event.data?.sessionId as string;
          console.log("Agent ready, session:", sessionId);
          break;
        }

        case "event": {
          const eventType = event.data?.eventType as string;
          const innerEvent = event.data?.event as Record<string, unknown> | undefined;

          // Permission request — handled regardless of streaming turn
          if (eventType === "permission_request" && innerEvent) {
            set({
              pendingPermission: {
                requestId: innerEvent.requestId as string,
                toolName: innerEvent.toolName as string,
                toolInput: (innerEvent.toolInput || innerEvent.input || {}) as Record<string, unknown>,
                description: innerEvent.description as string | undefined,
              },
            });
            break;
          }

          if (!streamingTurn) return;

          switch (eventType) {
            case "text_delta": {
              const text = (innerEvent as Record<string, string>)?.text || "";
              const updatedTurn = {
                ...streamingTurn,
                responseText: streamingTurn.responseText + text,
                status: "streaming" as TurnStatus,
              };
              set({
                streamingTurn: updatedTurn,
                turns: turns.map((t) =>
                  t.id === updatedTurn.id ? updatedTurn : t,
                ),
              });
              break;
            }

            case "message_update": {
              // pi-agent-server wraps text_delta/thinking_delta inside
              // message_update envelopes with nested assistantMessageEvent.
              const assistantEvent =
                (innerEvent as Record<string, unknown>)?.assistantMessageEvent as
                  Record<string, unknown> | undefined;
              if (assistantEvent) {
                const deltaType = assistantEvent.type as string;
                const deltaText = assistantEvent.delta as string;
                if (
                  (deltaType === "text_delta" || deltaType === "thinking_delta") &&
                  deltaText
                ) {
                  const updatedTurn = {
                    ...streamingTurn,
                    responseText: streamingTurn.responseText + deltaText,
                    status: "streaming" as TurnStatus,
                  };
                  set({
                    streamingTurn: updatedTurn,
                    turns: turns.map((t) =>
                      t.id === updatedTurn.id ? updatedTurn : t,
                    ),
                  });
                }
              }
              break;
            }

            case "tool_execution_start": {
              const activity: ActivityItem = {
                id: (innerEvent?.toolCallId as string) || `tool-${Date.now()}`,
                type: "tool",
                status: "running",
                toolName: innerEvent?.toolName as string,
                toolInput: innerEvent?.args as Record<string, unknown>,
                intent: (innerEvent as Record<string, string>)?.intent,
                displayName: (innerEvent as Record<string, string>)?.displayName,
              };
              const updatedTurn = {
                ...streamingTurn,
                activities: [...streamingTurn.activities, activity],
                status: "tool_active" as TurnStatus,
              };
              set({
                streamingTurn: updatedTurn,
                turns: turns.map((t) =>
                  t.id === updatedTurn.id ? updatedTurn : t,
                ),
              });
              break;
            }

            case "tool_execution_end": {
              const toolCallId = innerEvent?.toolCallId as string;
              const updatedTurn = {
                ...streamingTurn,
                activities: streamingTurn.activities.map((a) =>
                  a.id === toolCallId
                    ? {
                        ...a,
                        status: (innerEvent?.isError ? "error" : "completed") as ActivityItem["status"],
                        toolResult: innerEvent?.result as string | undefined,
                        error: innerEvent?.error as string | undefined,
                      }
                    : a,
                ),
              };
              set({
                streamingTurn: updatedTurn,
                turns: turns.map((t) =>
                  t.id === updatedTurn.id ? updatedTurn : t,
                ),
              });
              break;
            }

            case "turn_end": {
              const usage = innerEvent?.usage as
                | { inputTokens: number; outputTokens: number }
                | undefined;
              const messageInfo = innerEvent?.message as Record<string, unknown> | undefined;
              const stopReason = messageInfo?.stopReason as string | undefined;
              const errorMessage = messageInfo?.errorMessage as string | undefined;

              // If the model returned an error, capture it
              if (stopReason === "error" && errorMessage) {
                set({
                  error: errorMessage,
                  isStreaming: false,
                  streamingTurn: null,
                });
                break;
              }

              const finalTurn = {
                ...streamingTurn,
                status: "complete" as TurnStatus,
                usage,
              };
              set({
                streamingTurn: null,
                isStreaming: false,
                turns: turns.map((t) =>
                  t.id === finalTurn.id ? finalTurn : t,
                ),
              });
              break;
            }
          }
          break;
        }

        case "assistant_message": {
          const msg = event.data?.message as ChatMessage | undefined;
          if (msg && streamingTurn) {
            const finalTurn = {
              ...streamingTurn,
              assistantMessage: msg,
              responseText: msg.content,
              status: "complete" as TurnStatus,
            };
            set({
              streamingTurn: null,
              isStreaming: false,
              messages: [...messages, msg],
              turns: turns.map((t) =>
                t.id === finalTurn.id ? finalTurn : t,
              ),
            });
          }
          break;
        }

        case "user_message": {
          const msg = event.data?.message as ChatMessage | undefined;
          if (msg) {
            const exists = messages.find((m) => m.id === msg.id);
            if (!exists) {
              set((s) => ({ messages: [...s.messages, msg] }));
            }
          }
          break;
        }

        case "error": {
          const errMsg = (event.data?.message as string) || "Unknown error";
          set({ error: errMsg, isStreaming: false, streamingTurn: null });
          break;
        }

        case "done": {
          set({ isStreaming: false, streamingTurn: null });
          break;
        }
      }
    },

    startSSEStream: (_url, _abortSignal) => {
      // Delegate to ensureSSEStream — SSE lifecycle is now managed
      // in sendMessage which ensures connection before POST.
      // This method is kept for external callers (page.tsx useEffect).
      get().ensureSSEStream();
    },

    stopSSEStream: () => {
      if (stopStreamFn) {
        stopStreamFn();
        stopStreamFn = null;
      }
    },

    // --- Agents ---

    loadAgents: async () => {
      try {
        const { agentApi } = await import("@/lib/api");
        const agentProfiles = await agentApi.listAgents();
        const mapped: AgentProfile[] = agentProfiles.map((a) => ({
          id: a.id,
          name: a.name,
          icon: a.icon || "🤖",
        }));
        set({ agents: mapped, selectedAgentId: mapped[0]?.id || "" });
      } catch {
        // ignore
      }
    },

    setSelectedAgent: (id) => set({ selectedAgentId: id }),

    // --- Input ---

    setInputValue: (value) => set({ inputValue: value }),

    // --- Permission ---

    respondToPermission: async (requestId, action) => {
      const { currentSessionId } = get();
      if (!currentSessionId) return;

      try {
        await sessionApi.respondToPermission(currentSessionId, {
          request_id: requestId,
          action,
        });
      } catch (err) {
        console.error("Failed to respond to permission:", err);
      }

      set({ pendingPermission: null });
    },

    clearPermission: () => set({ pendingPermission: null }),

    // --- Internal ---

    _setError: (error) => set({ error }),
  };
});
