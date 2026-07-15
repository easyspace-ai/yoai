"use client";

import { Spinner } from "@workbench/ui/spinner";
import { cn } from "@workbench/ui/utils";
import { IconPlus, IconTrash, IconMessage, IconPencil, IconSearch, IconX } from "@tabler/icons-react";
import { useState, useRef, useMemo } from "react";
import type { Session } from "@/lib/api";

export interface SessionListProps {
  sessions: Session[];
  activeSessionId: string | null;
  loading: boolean;
  onCreateSession: () => void;
  onSelectSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onRenameSession: (id: string, title: string) => void;
}

export function SessionList({
  sessions,
  activeSessionId,
  loading,
  onCreateSession,
  onSelectSession,
  onDeleteSession,
  onRenameSession,
}: SessionListProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Filter sessions by search query
  const filteredSessions = useMemo(() => {
    if (!searchQuery.trim()) return sessions;
    const q = searchQuery.toLowerCase();
    return sessions.filter(
      (s) => s.title?.toLowerCase().includes(q) || s.id.toLowerCase().includes(q),
    );
  }, [sessions, searchQuery]);

  const startEditing = (id: string, currentTitle: string) => {
    setEditingId(id);
    setEditTitle(currentTitle);
    setTimeout(() => inputRef.current?.select(), 50);
  };

  const commitEdit = () => {
    if (editingId && editTitle.trim()) {
      onRenameSession(editingId, editTitle.trim());
    }
    setEditingId(null);
  };

  return (
    <div className="w-60 border-r border-border flex flex-col shrink-0 bg-[var(--sidebar-bg,var(--background))]">
      {/* Header */}
      <div className="flex items-center justify-between h-10 px-3 border-b border-border">
        <span className="text-[13px] font-semibold text-foreground">Sessions</span>
        <button
          onClick={onCreateSession}
          className="h-6 w-6 flex items-center justify-center rounded-md hover:bg-foreground/5 transition-colors"
          title="New session"
        >
          <IconPlus className="h-3.5 w-3.5 text-muted-foreground" />
        </button>
      </div>

      {/* Search */}
      <div className="px-2 py-1.5">
        <div className="relative">
          <IconSearch className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search..."
            className="w-full h-7 pl-7 pr-6 rounded-md border border-border/50 bg-foreground/[0.04] text-[13px] placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-ring"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <IconX className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Session list */}
      <div className="flex-1 min-h-0 overflow-y-auto py-0.5">
        {loading ? (
          <div className="flex justify-center py-4">
            <Spinner className="h-4 w-4" />
          </div>
        ) : sessions.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <IconMessage className="h-8 w-8 mx-auto text-muted-foreground opacity-20 mb-2" />
            <p className="text-[13px] text-muted-foreground">No sessions yet</p>
            <button
              className="mt-2 text-[13px] text-accent hover:underline"
              onClick={onCreateSession}
            >
              <IconPlus className="h-3 w-3 inline mr-1" />
              New Chat
            </button>
          </div>
        ) : filteredSessions.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-[13px] text-muted-foreground">No matching sessions</p>
          </div>
        ) : (
          filteredSessions.map((session) => {
            const isActive = session.id === activeSessionId;
            const isEditing = session.id === editingId;

            return (
              <div
                key={session.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  if (!isEditing) onSelectSession(session.id);
                }}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && !isEditing) {
                    e.preventDefault();
                    onSelectSession(session.id);
                  }
                }}
                className={cn(
                  "w-full text-left mx-1.5 px-2.5 py-1.5 rounded-md flex items-center gap-2 transition-colors group cursor-pointer",
                  isActive
                    ? "bg-foreground/[0.06]"
                    : "hover:bg-foreground/[0.04]",
                )}
              >
                <IconMessage className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
                {isEditing ? (
                  <input
                    ref={inputRef}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    onBlur={commitEdit}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        commitEdit();
                      } else if (e.key === "Escape") {
                        setEditingId(null);
                      }
                    }}
                    className="flex-1 min-w-0 bg-transparent border-b border-accent text-[13px] outline-none"
                    onClick={(e) => e.stopPropagation()}
                    autoFocus
                  />
                ) : (
                  <span className="flex-1 truncate text-[13px] text-muted-foreground">
                    {session.title || "New Chat"}
                  </span>
                )}
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      startEditing(session.id, session.title || "New Chat");
                    }}
                    className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 text-muted-foreground hover:text-foreground"
                    title="Rename"
                  >
                    <IconPencil className="h-3 w-3" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSession(session.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 text-muted-foreground hover:text-destructive"
                    title="Delete"
                  >
                    <IconTrash className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
