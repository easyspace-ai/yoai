"use client";

import { useMemo } from "react";
import { cn } from "@workbench/ui/utils";
import {
  IconCircleCheck,
  IconCircleX,
  IconCircle,
  IconPencil,
  IconFilePencil,
  IconLoader2,
} from "@tabler/icons-react";
import type { ActivityItem } from "@/stores/chat-store";
import { ResponseCard } from "./ResponseCard";

const SIZE_CONFIG = {
  fontSize: "text-[13px]",
  iconSize: "w-3 h-3",
  spinnerSize: "text-[10px]",
} as const;

export interface TurnCardProps {
  turnId: string;
  activities: ActivityItem[];
  responseText: string;
  status: string;
  isStreaming: boolean;
  usage?: { inputTokens: number; outputTokens: number };
}

function getToolDisplayName(name: string): string {
  const stripped = name.replace(/^mcp__[^_]+__/, "");
  const displayNames: Record<string, string> = {
    TodoWrite: "Todo List Updated",
    set_session_labels: "Set Session Labels",
    set_session_status: "Set Session Status",
    get_session_info: "Get Session Info",
    list_sessions: "List Sessions",
  };
  return displayNames[stripped] || stripped;
}

function computeEditWriteDiffStats(
  toolName: string | undefined,
  toolInput: Record<string, unknown> | undefined,
): { additions: number; deletions: number } | null {
  if (!toolName || !toolInput) return null;
  if (toolName === "Edit") {
    const oldString = (toolInput.old_string as string) ?? "";
    const newString = (toolInput.new_string as string) ?? "";
    if (!oldString && !newString) return null;
    const oldLines = oldString.split("\n").length;
    const newLines = newString.split("\n").length;
    const deletions = oldLines;
    const additions = newLines;
    return { additions, deletions };
  }
  if (toolName === "Write") {
    const content = (toolInput.content as string) ?? "";
    if (!content) return null;
    const lines = content.split("\n").length;
    return { additions: lines, deletions: 0 };
  }
  return null;
}

function formatToolInput(
  input: Record<string, unknown> | undefined,
  toolName?: string,
): string {
  if (!input || Object.keys(input).length === 0) return "";
  if (toolName === "mcp__session__call_llm") return "";

  const parts: string[] = [];
  const isEditOrWrite = toolName === "Edit" || toolName === "Write";

  for (const [key, value] of Object.entries(input)) {
    if (key === "_intent" || key === "description" || value === undefined || value === null) continue;
    if (isEditOrWrite && key !== "file_path") continue;
    let valStr = typeof value === "string"
      ? value.replace(/\s+/g, " ").trim()
      : JSON.stringify(value);
    parts.push(valStr);
    if (parts.length >= 2) break;
  }
  return parts.join(" ");
}

function getPreviewText(activities: ActivityItem[], isStreaming: boolean, isComplete: boolean): string {
  const activityWithIntent = activities.find((a) => a.intent);
  if (activityWithIntent?.intent) return activityWithIntent.intent;

  const runningTools = activities.filter((a) => a.status === "running" && a.toolName);
  if (runningTools.length > 0) {
    const names = runningTools.map((a) => getToolDisplayName(a.toolName!)).slice(0, 3);
    return `${names.join(", ")}...`;
  }

  if (isComplete || (!isStreaming && activities.length > 0)) {
    const errorCount = activities.filter((a) => a.status === "error").length;
    const label = `${activities.length} step${activities.length > 1 ? "s" : ""} completed`;
    return errorCount > 0 ? `${label}, ${errorCount} error${errorCount > 1 ? "s" : ""}` : label;
  }

  return "Starting...";
}

function ActivityStatusIcon({
  status,
  toolName,
}: {
  status: string;
  toolName?: string;
}) {
  const renderIcon = () => {
    switch (status) {
      case "pending":
        return <IconCircle className={cn(SIZE_CONFIG.iconSize, "shrink-0 text-muted-foreground/50")} />;
      case "running":
        return (
          <div className="flex items-center justify-center shrink-0">
            <IconLoader2 className={cn(SIZE_CONFIG.iconSize, "animate-spin text-blue-500")} />
          </div>
        );
      case "completed":
        if (toolName === "Edit") {
          return <IconPencil className={cn(SIZE_CONFIG.iconSize, "shrink-0 text-accent")} />;
        }
        if (toolName === "Write") {
          return <IconFilePencil className={cn(SIZE_CONFIG.iconSize, "shrink-0 text-accent")} />;
        }
        return <IconCircleCheck className={cn(SIZE_CONFIG.iconSize, "shrink-0 text-success")} />;
      case "error":
        return <IconCircleX className={cn(SIZE_CONFIG.iconSize, "shrink-0 text-destructive")} />;
      default:
        return <IconCircle className={cn(SIZE_CONFIG.iconSize, "shrink-0 text-muted-foreground/50")} />;
    }
  };
  return <span className="shrink-0">{renderIcon()}</span>;
}

function ActivityRow({ activity }: { activity: ActivityItem }) {
  const toolDisplay = activity.displayName || (activity.toolName ? getToolDisplayName(activity.toolName) : "Processing");
  const isMcpTool = activity.toolName?.startsWith("mcp__") ?? false;
  const intentOrDescription = activity.intent || (activity.toolInput?.description as string | undefined);
  const inputSummary = formatToolInput(activity.toolInput, activity.toolName);
  const diffStats = computeEditWriteDiffStats(activity.toolName, activity.toolInput);
  const filePath = typeof activity.toolInput?.file_path === "string" ? activity.toolInput.file_path : undefined;

  if (activity.type === "intermediate") {
    const displayContent = activity.status === "running" ? "Thinking..." : activity.intent || "";
    return (
      <div className="flex items-center gap-2 py-0.5 text-[13px] text-muted-foreground">
        <span className="shrink-0">
          <IconLoader2 className="h-3 w-3 animate-spin" />
        </span>
        <span className="truncate">{displayContent}</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 py-0.5 text-[13px] text-muted-foreground min-w-0">
      <ActivityStatusIcon status={activity.status} toolName={activity.toolName} />

      {isMcpTool ? (
        <>
          <span className="shrink-0">{toolDisplay}</span>
          {(intentOrDescription || inputSummary) && (
            <span className="truncate flex-1 min-w-0">
              <span className="opacity-60">·</span>
              {" "}
              <span>{intentOrDescription || inputSummary}</span>
            </span>
          )}
        </>
      ) : (
        <span className="shrink-0">{toolDisplay}</span>
      )}

      {!isMcpTool && diffStats && (
        <span className="flex items-center gap-1.5 text-[10px] shrink-0">
          {diffStats.deletions > 0 && (
            <span className="px-1.5 py-0.5 bg-destructive/5 rounded-[4px] text-destructive">
              {diffStats.deletions}
            </span>
          )}
          {diffStats.additions > 0 && (
            <span className="px-1.5 py-0.5 bg-success/5 rounded-[4px] text-success">
              {diffStats.additions}
            </span>
          )}
          {filePath && (
            <span className="px-1.5 py-0.5 bg-background rounded-[4px] text-[11px] text-foreground/70 shadow-[0_1px_2px_0_rgba(0,0,0,0.04)]">
              {filePath.split("/").pop()}
            </span>
          )}
        </span>
      )}

      {!isMcpTool && !diffStats && activity.toolName === "Read" && filePath && (
        <span className="px-1.5 py-0.5 bg-background rounded-[4px] text-[11px] text-foreground/70 shrink-0 shadow-[0_1px_2px_0_rgba(0,0,0,0.04)]">
          {filePath.split("/").pop()}
        </span>
      )}

      {!isMcpTool && (intentOrDescription || inputSummary) && (
        <span className="truncate flex-1 min-w-0">
          {intentOrDescription && (
            <span className="opacity-60">· {intentOrDescription}</span>
          )}
          {inputSummary && (
            <>
              <span className="opacity-60">· </span>
              <span className="opacity-50">{inputSummary}</span>
            </>
          )}
        </span>
      )}

      {activity.status === "error" && activity.error && (
        <span
          className="px-1.5 py-0.5 bg-destructive/5 rounded-[4px] text-[10px] text-destructive font-medium shrink-0 cursor-default"
          title={activity.error}
        >
          Error
        </span>
      )}
    </div>
  );
}

export function TurnCard({
  turnId,
  activities,
  responseText,
  status,
  isStreaming,
  usage,
}: TurnCardProps) {
  const hasPlanActivity = useMemo(
    () => activities.some((a) => a.type === "plan"),
    [activities],
  );

  const isComplete = status === "complete";
  const hasActivities = activities.filter((a) => a.type !== "plan").length > 0;
  const turnPhase = status;

  const isThinking = (turnPhase === "pending" || turnPhase === "tool_active") && isStreaming && !responseText;

  if (activities.length === 0 && !responseText && isComplete) {
    return null;
  }

  return (
    <div className="space-y-1">
      {hasPlanActivity && responseText ? (
        <ResponseCard text={responseText} isStreaming={isStreaming && !isComplete} isPlan />
      ) : (
        <>
          {hasActivities && (
            <div className="pl-4 border-l-2 border-muted ml-[13px] space-y-0.5 mb-1.5">
              {activities.map((activity) => {
                if (activity.type === "plan") return null;
                return <ActivityRow key={activity.id} activity={activity} />;
              })}
              {isThinking && !responseText && (
                <div className="flex items-center gap-2 py-0.5 text-[13px] text-muted-foreground">
                  <IconLoader2 className="h-3 w-3 animate-spin" />
                  <span>Thinking...</span>
                </div>
              )}
            </div>
          )}

          <ResponseCard
            text={responseText}
            isStreaming={isStreaming && !isComplete}
          />
        </>
      )}

      {usage && isComplete && (
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground/50">
          <span>{usage.inputTokens}↑ + {usage.outputTokens}↓ tokens</span>
        </div>
      )}
    </div>
  );
}
