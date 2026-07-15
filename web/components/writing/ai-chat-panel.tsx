"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@workbench/ui/utils";
import { Button } from "@workbench/ui/button";
import { Input } from "@workbench/ui/input";
import { Spinner } from "@workbench/ui/spinner";
import { useWritingStore } from "@/stores/writing-store";
import { useI18n } from "@/lib/i18n";
import { IconSend, IconTrash, IconRobot, IconUser, IconSparkles } from "@tabler/icons-react";

export function AiChatPanel() {
  const {
    selectedDocumentId,
    documentContent,
    chatMessages,
    chatInput,
    chatLoading,
    setChatInput,
    sendChatMessage,
    clearChat,
  } = useWritingStore();
  const t = useI18n().writing.aiChat;

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chatMessages]);

  if (!selectedDocumentId) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendChatMessage();
  };

  return (
    <div className="flex flex-col h-full min-h-0 border-l border-border bg-background">
      <div className="flex items-center justify-between h-8 px-2 border-b border-border shrink-0">
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
          <IconSparkles className="h-3 w-3 text-primary" />
          {t.title}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-5 w-5"
          onClick={clearChat}
          title={t.clearChat}
        >
          <IconTrash className="h-3 w-3" />
        </Button>
      </div>

      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto p-2 space-y-2">
        {chatMessages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full px-3 text-center">
            <IconRobot className="h-8 w-8 text-muted-foreground/40 mb-2" />
            <p className="text-xs text-muted-foreground">{t.askForHelp}</p>
            <p className="text-[11px] text-muted-foreground/60 mt-1">
              {t.aiHelpDesc}
            </p>
            <div className="mt-3 space-y-1.5">
              {t.suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  className="block w-full text-left px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground hover:bg-accent rounded-sm transition-colors"
                  onClick={() => {
                    setChatInput(suggestion);
                    inputRef.current?.focus();
                  }}
                >
                  &quot;{suggestion}&quot;
                </button>
              ))}
            </div>
          </div>
        )}

        {chatMessages.map((msg) => (
          <div
            key={msg.id}
            className={cn(
              "flex gap-2 p-2 rounded-md text-xs",
              msg.role === "user"
                ? "bg-primary/5 ml-4"
                : "bg-muted mr-4",
            )}
          >
            <div className="shrink-0 mt-0.5">
              {msg.role === "user" ? (
                <IconUser className="h-4 w-4 text-muted-foreground" />
              ) : (
                <IconRobot className="h-4 w-4 text-primary" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] text-muted-foreground/60 mb-0.5">
                {msg.role === "user" ? t.you : t.ai} ·{" "}
                {new Date(msg.timestamp).toLocaleTimeString()}
              </p>
              <div className="text-xs leading-relaxed whitespace-pre-wrap">
                {msg.content}
              </div>
            </div>
          </div>
        ))}

        {chatLoading && (
          <div className="flex items-center gap-2 px-2 py-3">
            <Spinner className="h-3 w-3" />
            <span className="text-[11px] text-muted-foreground">{t.thinking}</span>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="p-2 border-t border-border shrink-0">
        <div className="flex items-center gap-1">
          <Input
            ref={inputRef}
            className="flex-1 h-7 text-xs"
            placeholder={t.inputPlaceholder}
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            disabled={chatLoading}
          />
          <Button
            variant="default"
            size="icon"
            className="h-7 w-7 shrink-0"
            type="submit"
            disabled={!chatInput.trim() || chatLoading}
          >
            <IconSend className="h-3 w-3" />
          </Button>
        </div>
      </form>
    </div>
  );
}
