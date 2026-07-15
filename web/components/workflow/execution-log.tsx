"use client";

import { cn } from "@workbench/ui/utils";
import { Button } from "@workbench/ui/button";
import { Badge } from "@workbench/ui/badge";
import { useWorkflowStore } from "@/stores/workflow-store";
import { useI18n } from "@/lib/i18n";
import { IconTerminal2, IconX, IconCircle, IconCircleCheck, IconCircleX, IconClock } from "@tabler/icons-react";

const STATUS_ICONS = {
  running: IconCircle,
  success: IconCircleCheck,
  failed: IconCircleX,
};

const STATUS_CLASSES = {
  running: "text-blue-500",
  success: "text-emerald-500",
  failed: "text-destructive",
};

export function ExecutionLog() {
  const {
    logs,
    activeExecutionId,
    executionTab,
    setExecutionTab,
  } = useWorkflowStore();
  const t = useI18n().workflow.executionLog;

  const filteredLogs = logs.filter((log) => {
    if (executionTab === "all") return true;
    if (executionTab === "running") return log.status === "running";
    if (executionTab === "completed") return log.status === "success";
    if (executionTab === "failed") return log.status === "failed";
    return true;
  });

  const TABS = ["all", "running", "completed", "failed"] as const;
  const TAB_LABELS: Record<string, string> = {
    all: t.all,
    running: t.running,
    completed: t.completed,
    failed: t.failed,
  };

  return (
    <div className="flex flex-col h-full min-h-0 border-t border-border bg-background">
      <div className="flex items-center h-8 px-2 border-b border-border shrink-0 gap-1">
        <IconTerminal2 className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
          {t.title}
        </span>

        <div className="flex-1" />

        <div className="flex items-center gap-0.5">
          {TABS.map((tab) => (
            <button
              key={tab}
              className={cn(
                "px-2 h-5 text-[10px] font-medium rounded-sm transition-colors",
                executionTab === tab
                  ? "bg-secondary text-secondary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => setExecutionTab(tab)}
            >
              {TAB_LABELS[tab]}
              {tab === "running" && activeExecutionId && (
                <span className="ml-1 text-blue-500">●</span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto font-mono">
        {filteredLogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full px-4 text-center">
            <IconTerminal2 className="h-8 w-8 text-muted-foreground/40 mb-2" />
            <p className="text-xs text-muted-foreground">{t.noLogs}</p>
            <p className="text-[11px] text-muted-foreground/60 mt-1">
              {t.runHint}
            </p>
          </div>
        ) : (
          filteredLogs.map((log) => {
            const StatusIcon = STATUS_ICONS[log.status];
            const statusClass = STATUS_CLASSES[log.status];
            return (
              <div
                key={log.id}
                className="border-b border-border/50 last:border-0"
              >
                <div className="flex items-center gap-2 px-3 py-1.5 bg-muted/30">
                  <StatusIcon
                    className={cn(
                      "h-3 w-3 shrink-0",
                      statusClass,
                      log.status === "running" && "animate-pulse",
                    )}
                  />
                  <span className="text-[10px] text-muted-foreground">
                    {log.workflowId}
                  </span>
                  <span className="text-[10px] text-muted-foreground/50">·</span>
                  <span className="text-[10px] text-muted-foreground/50">
                    {new Date(log.startedAt).toLocaleTimeString()}
                  </span>
                  <Badge
                    variant="secondary"
                    className={cn(
                      "h-4 px-1 text-[10px] ml-auto",
                      log.status === "success" && "bg-emerald-500/10 text-emerald-500",
                      log.status === "failed" && "bg-destructive/10 text-destructive",
                      log.status === "running" && "bg-blue-500/10 text-blue-500",
                    )}
                  >
                    {log.status}
                  </Badge>
                </div>

                <pre className="px-3 py-2 text-[11px] leading-relaxed text-muted-foreground whitespace-pre-wrap break-all max-h-48 overflow-y-auto">
                  {log.logs}
                </pre>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
