"use client";

import { useState } from "react";
import { Button } from "@workbench/ui/button";
import { cn } from "@workbench/ui/utils";
import { useI18n } from "@/lib/i18n";
import { IconShieldExclamation, IconCheck, IconX, IconChevronDown, IconChevronRight } from "@tabler/icons-react";

export interface PermissionRequestData {
  requestId: string;
  toolName: string;
  toolInput: Record<string, unknown>;
  description?: string;
}

export interface PermissionRequestProps {
  request: PermissionRequestData;
  onAllow: (requestId: string) => void;
  onAlwaysAllow: (requestId: string, toolName: string) => void;
  onDeny: (requestId: string) => void;
  className?: string;
}

function formatValue(v: unknown): string {
  if (typeof v === "string") {
    if (v.length > 80) return v.slice(0, 80) + "…";
    return v;
  }
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (v === null) return "null";
  if (v === undefined) return "—";
  if (typeof v === "object") {
    try {
      const s = JSON.stringify(v);
      return s.length > 120 ? s.slice(0, 120) + "…" : s;
    } catch {
      return "[object]";
    }
  }
  return String(v);
}

function getToolDescription(toolName: string): string {
  const descriptions: Record<string, string> = {
    read: "Read file contents",
    edit: "Apply text edits to a file",
    write: "Create or overwrite a file",
    bash: "Execute a shell command",
    grep: "Search file contents with regex",
    find: "Find files by name pattern",
    ls: "List directory contents",
    web_search: "Search the web",
    web_fetch: "Fetch content from a URL",
    todo_write: "Update the task list",
    task: "Launch a sub-agent",
    list_feeds: "List RSS feed subscriptions",
    add_feed: "Add a new RSS feed",
    get_articles: "Get articles from feeds",
    refresh_feed: "Refresh an RSS feed",
    search_notes: "Search knowledge base",
    read_note: "Read a note",
    write_note: "Create or update a note",
    list_tree: "List knowledge base directory",
    save_item: "Save a clipping to knowledge base",
    list_workflows: "List automated workflows",
    create_workflow: "Create a new workflow",
    run_workflow: "Execute a workflow",
    list_skills: "List installed skills",
    create_skill: "Create a new skill",
  };
  return descriptions[toolName] || `Execute "${toolName}"`;
}

export function PermissionRequest({
  request,
  onAllow,
  onAlwaysAllow,
  onDeny,
  className,
}: PermissionRequestProps) {
  const [showDetails, setShowDetails] = useState(false);
  const t = useI18n().chat.permission;

  const inputEntries = Object.entries(request.toolInput);
  const description = request.description || getToolDescription(request.toolName);

  return (
    <div
      className={cn(
        "rounded-lg border border-amber-500/30 bg-amber-50/10 p-3 space-y-2",
        className,
      )}
    >
      <div className="flex items-center gap-2">
        <IconShieldExclamation className="h-4 w-4 text-amber-500 shrink-0" />
        <span className="text-sm font-medium text-foreground">
          {t.required}
        </span>
        <span className="text-xs text-muted-foreground ml-auto font-mono">
          {request.toolName}
        </span>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">
        {description}
      </p>

      {inputEntries.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowDetails(!showDetails)}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            {showDetails ? (
              <IconChevronDown className="h-3 w-3" />
            ) : (
              <IconChevronRight className="h-3 w-3" />
            )}
            <span>{t.arguments} ({inputEntries.length})</span>
          </button>

          {showDetails && (
            <div className="mt-1.5 space-y-1 max-h-32 overflow-y-auto">
              {inputEntries.map(([key, val]) => (
                <div key={key} className="flex gap-2 text-xs">
                  <span className="font-mono text-muted-foreground shrink-0 min-w-[80px] text-right">
                    {key}
                  </span>
                  <span className="text-foreground/80 break-all font-mono">
                    {formatValue(val)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex items-center gap-2 pt-1">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs border-amber-500/30 hover:bg-amber-50/30 hover:border-amber-500/50"
          onClick={() => onAlwaysAllow(request.requestId, request.toolName)}
        >
          <IconCheck className="h-3 w-3 mr-1" />
          {t.alwaysAllow}
        </Button>

        <Button
          size="sm"
          className="h-7 text-xs"
          onClick={() => onAllow(request.requestId)}
        >
          <IconCheck className="h-3 w-3 mr-1" />
          {t.allowOnce}
        </Button>

        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs text-destructive hover:bg-destructive/10"
          onClick={() => onDeny(request.requestId)}
        >
          <IconX className="h-3 w-3 mr-1" />
          {t.deny}
        </Button>
      </div>
    </div>
  );
}
