"use client";

import { useRef, useEffect, useCallback, useState } from "react";
import { IconRobot, IconMessage, IconPlus, IconArrowDown } from "@tabler/icons-react";
import { Button } from "@workbench/ui/button";
import { Spinner } from "@workbench/ui/spinner";
import { cn } from "@workbench/ui/utils";
import type { Turn } from "@/stores/chat-store";
import type { ChatMessage } from "@/lib/api";
import type { AgentProfile } from "@/stores/chat-store";
import { TurnCard, UserMessageBubble, SystemMessage } from "@workbench/ui";

export interface ChatViewProps {
  /** All messages for the current session */
  messages: ChatMessage[];
  /** Derived turns */
  turns: Turn[];
  /** Currently streaming turn */
  streamingTurn: Turn | null;
  /** Whether the agent is streaming */
  isStreaming: boolean;
  /** Whether messages are loading */
  messagesLoading: boolean;
  /** Current session ID */
  currentSessionId: string | null;
  /** Current agent info */
  activeAgent?: AgentProfile;
  /** Called when user clicks "New Chat" (empty state) */
  onNewSession?: () => void;
  /** Whether there are more historical messages to load */
  hasMore?: boolean;
  /** Called to load older messages (reverse pagination) */
  onLoadMore?: () => void;
  /** Whether more messages are being loaded */
  loadingMore?: boolean;
}

// ============================================================
// ChatView
// ============================================================

export function ChatView({
  messages,
  turns,
  streamingTurn,
  isStreaming,
  messagesLoading,
  currentSessionId,
  activeAgent,
  onNewSession,
  hasMore,
  onLoadMore,
  loadingMore,
}: ChatViewProps) {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isAtBottomRef = useRef(true);
  const [showScrollBtn, setShowScrollBtn] = useState(false);

  // Track scroll position
  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    isAtBottomRef.current = atBottom;
    setShowScrollBtn(!atBottom);
  }, []);

  // Auto-scroll to bottom when new content arrives (while at bottom)
  useEffect(() => {
    if (isAtBottomRef.current && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, streamingTurn?.responseText, streamingTurn?.activities]);

  // Scroll to bottom when switching sessions
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "auto" });
    }
    isAtBottomRef.current = true;
    setShowScrollBtn(false);
  }, [currentSessionId]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    isAtBottomRef.current = true;
    setShowScrollBtn(false);
  };

  // Collect IDs of messages already shown in turns (user + assistant)
  const turnMessageIds = new Set<string>();
  for (const turn of turns) {
    turnMessageIds.add(turn.userMessage.id);
    if (turn.assistantMessage) turnMessageIds.add(turn.assistantMessage.id);
  }
  // Standalone system / error messages not covered by turns
  const standaloneMessages = messages.filter(
    (m) => !turnMessageIds.has(m.id) && (m.role === "system" || m.role === "error"),
  );

  // Render combined turn data (historical turns + streaming turn)
  const displayTurns = [...turns];
  if (streamingTurn && !displayTurns.find((t) => t.id === streamingTurn.id)) {
    displayTurns.push(streamingTurn);
  }

  // --- Empty states ---
  if (!currentSessionId) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-0 text-muted-foreground gap-3">
        <IconRobot className="h-16 w-16 opacity-20" />
        <p className="text-sm">Select a session or create a new one</p>
        {onNewSession && (
          <Button size="sm" onClick={onNewSession}>
            <IconPlus className="h-3.5 w-3.5 mr-1" />
            New Chat
          </Button>
        )}
      </div>
    );
  }

  if (messagesLoading && messages.length === 0) {
    return (
      <div className="flex-1 flex justify-center items-center min-h-0">
        <Spinner className="h-5 w-5" />
      </div>
    );
  }

  if (messages.length === 0 && !isStreaming) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-0 text-muted-foreground gap-2">
        <IconMessage className="h-12 w-12 opacity-20" />
        <p className="text-sm">
          Start a conversation with {activeAgent?.name || "the agent"}
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 relative">
      {/* Messages area */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto px-4 py-4 space-y-4"
      >
        {/* Load more historical messages (reverse pagination) */}
        {hasMore && (
          <div className="flex justify-center">
            <Button
              variant="ghost"
              size="sm"
              onClick={onLoadMore}
              disabled={loadingMore}
              className="text-xs text-muted-foreground"
            >
              {loadingMore ? (
                <>
                  <Spinner className="h-3 w-3 mr-1" />
                  Loading...
                </>
              ) : (
                "Load earlier messages"
              )}
            </Button>
          </div>
        )}

        {/* Standalone system / error messages */}
        {standaloneMessages.map((msg) => {
          const msgType = msg.role === "error" ? "error" : msg.role === "warning" ? "warning" : msg.role === "info" ? "info" : "system";
          return (
            <SystemMessage
              key={msg.id}
              content={msg.content}
              type={msgType}
            />
          );
        })}

        {/* Turn cards */}
        {displayTurns.map((turn) => {
          const userContent = turn.userMessage.content;
          const isStreamingTurn = turn.id === streamingTurn?.id && isStreaming;

          return (
            <div key={turn.id} className="space-y-3">
              {/* User message — right-aligned bubble */}
              <div className="flex flex-col items-end">
                <UserMessageBubble
                  content={userContent}
                />
              </div>

              {/* AI turn — inline, no card wrapper (Craft style) */}
              <TurnCard
                turnId={turn.id}
                activities={turn.activities}
                response={turn.responseText
                  ? { text: turn.responseText, isStreaming: isStreamingTurn }
                  : undefined}
                isStreaming={isStreamingTurn}
                isComplete={turn.status === "complete"}
                usage={turn.usage}
              />
            </div>
          );
        })}

        {/* Streaming indicator for empty streaming turn */}
        {isStreaming && streamingTurn && streamingTurn.responseText === "" && streamingTurn.activities.length === 0 && (
          <div className="flex items-center gap-2.5 text-muted-foreground animate-pulse">
            <div className="h-2 w-2 rounded-full bg-accent/60" />
            <span className="text-[15px]">Thinking...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Scroll-to-bottom button */}
      {showScrollBtn && (
        <button
          onClick={scrollToBottom}
          className={cn(
            "absolute bottom-4 right-4 h-8 w-8 rounded-full border border-border bg-background shadow-md",
            "flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors",
            "animate-in fade-in slide-in-from-bottom-2",
          )}
        >
          <IconArrowDown className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

