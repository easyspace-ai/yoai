"use client";

import { useEffect, useCallback, useState } from "react";
import { useChatStore } from "@/stores/chat-store";
import { useSettingsStore } from "@/stores/settings-store";
import { SessionList } from "@/components/chat/SessionList";
import { ChatView } from "@/components/chat/ChatView";
import { ChatInput, type PermissionMode } from "@/components/chat/ChatInput";
import { PermissionRequest } from "@/components/chat/PermissionRequest";
import { IconAlertTriangle, IconX } from "@tabler/icons-react";

export default function ChatPage() {
  const store = useChatStore();
  const settings = useSettingsStore((s) => s.settings);
  const [permMode, setPermMode] = useState<PermissionMode>("allow-all");

  // Initialize: load sessions and agents
  useEffect(() => {
    store.fetchSessions();
    store.loadAgents();
  }, []);

  // Auto-select first session
  useEffect(() => {
    if (!store.currentSessionId && store.sessions.length > 0) {
      store.switchSession(store.sessions[0].id);
    }
  }, [store.sessions, store.currentSessionId]);

  // When session is created/changed, ensure SSE stream is connected.
  // (sendMessage also calls ensureSSEStream before POST to eliminate race conditions.)
  useEffect(() => {
    if (store.currentSessionId) {
      store.ensureSSEStream();
    }
  }, [store.currentSessionId]);

  // --- Handlers ---

  const handleCreateSession = useCallback(() => {
    const agentId = store.selectedAgentId || store.agents[0]?.id;
    if (!agentId) return;
    store.createSession(agentId, "New Chat");
  }, [store.selectedAgentId, store.agents]);

  const handleSelectSession = useCallback(
    (id: string) => {
      store.switchSession(id);
    },
    [],
  );

  const handleDeleteSession = useCallback(
    (id: string) => {
      store.deleteSession(id);
    },
    [],
  );

  const handleRenameSession = useCallback(
    (id: string, title: string) => {
      store.updateSessionTitle(id, title);
    },
    [],
  );

  const handleSend = useCallback(() => {
    if (!store.inputValue.trim()) return;

    // If no active session, create one first
    if (!store.currentSessionId) {
      const agentId = store.selectedAgentId || store.agents[0]?.id;
      if (!agentId) return;
      store.createSession(agentId, "New Chat").then((session) => {
        if (session && store.inputValue.trim()) {
          store.sendMessage(store.inputValue.trim());
          store.setInputValue("");
        }
      });
      return;
    }

    store.sendMessage(store.inputValue.trim());
    store.setInputValue("");
  }, [store.currentSessionId, store.inputValue, store.selectedAgentId, store.agents]);

  const handleStop = useCallback(() => {
    store.abortGeneration();
  }, []);

  const handlePermissionAllow = useCallback(
    (requestId: string) => {
      store.respondToPermission(requestId, "allow");
    },
    [],
  );

  const handlePermissionAlwaysAllow = useCallback(
    (requestId: string, _toolName: string) => {
      store.respondToPermission(requestId, "always_allow");
    },
    [],
  );

  const handlePermissionDeny = useCallback(
    (requestId: string) => {
      store.respondToPermission(requestId, "deny");
    },
    [],
  );

  const activeAgent = store.agents.find((a) => a.id === store.selectedAgentId);

  return (
    <div className="flex h-full min-h-0">
      {/* Session sidebar */}
      <SessionList
        sessions={store.sessions}
        activeSessionId={store.currentSessionId}
        loading={store.sessionsLoading}
        onCreateSession={handleCreateSession}
        onSelectSession={handleSelectSession}
        onDeleteSession={handleDeleteSession}
        onRenameSession={handleRenameSession}
      />

      {/* Main chat area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-background">
        {/* Chat header — compact, Craft-style */}
        <div className="flex items-center h-10 px-4 border-b border-border shrink-0">
          <span className="text-[13px] font-semibold truncate text-foreground">
            {store.sessions.find((s) => s.id === store.currentSessionId)?.title || "Chat"}
          </span>
        </div>

        {/* Error banner */}
        {store.error && (
          <div className="flex items-start gap-2 mx-4 mt-3 px-3 py-2 rounded-lg bg-destructive/10 border border-destructive/20 text-[13px] text-destructive-text">
            <IconAlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-destructive" />
            <div className="flex-1 min-w-0 break-words">{store.error}</div>
            <button
              onClick={() => store._setError(null)}
              className="shrink-0 hover:opacity-70 transition-opacity"
            >
              <IconX className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Messages */}
        <ChatView
          messages={store.messages}
          turns={store.turns}
          streamingTurn={store.streamingTurn}
          isStreaming={store.isStreaming}
          messagesLoading={store.messagesLoading}
          currentSessionId={store.currentSessionId}
          activeAgent={activeAgent}
          onNewSession={handleCreateSession}
        />

        {/* Input or Permission */}
        {store.pendingPermission ? (
          <PermissionRequest
            request={store.pendingPermission}
            onAllow={handlePermissionAllow}
            onAlwaysAllow={handlePermissionAlwaysAllow}
            onDeny={handlePermissionDeny}
          />
        ) : (
          <ChatInput
            value={store.inputValue}
            onChange={store.setInputValue}
            onSend={handleSend}
            onStop={handleStop}
            isStreaming={store.isStreaming}
            placeholder={
              activeAgent
                ? `Message ${activeAgent.name}...`
                : "Select an agent to start..."
            }
            modelName={settings.piModel || undefined}
            models={settings.piModel ? [settings.piModel] : []}
            permissionMode={permMode}
            onPermissionModeChange={setPermMode}
          />
        )}
      </div>
    </div>
  );
}
