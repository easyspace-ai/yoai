"use client";

import { WorkflowList } from "@/components/workflow/workflow-list";
import { NodePalette } from "@/components/workflow/node-palette";
import { EditorCanvas } from "@/components/workflow/editor-canvas";
import { NodeConfig } from "@/components/workflow/node-config";
import { ExecutionLog } from "@/components/workflow/execution-log";
import { useWorkflowStore } from "@/stores/workflow-store";
import { useI18n } from "@/lib/i18n";
import { useState } from "react";
import { Button } from "@workbench/ui/button";
import { cn } from "@workbench/ui/utils";
import { IconTerminal2, IconChevronUp } from "@tabler/icons-react";

export default function WorkflowPage() {
  const { nodeConfigOpen } = useWorkflowStore();
  const [logExpanded, setLogExpanded] = useState(false);
  const t = useI18n().workflow.executionLog;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-1 min-h-0">
        <div className="w-48 shrink-0 h-full min-h-0">
          <WorkflowList />
        </div>

        <div className="w-48 shrink-0 h-full min-h-0">
          <NodePalette />
        </div>
        <div className="flex-1 min-w-0 min-h-0">
          <EditorCanvas />
        </div>

        {nodeConfigOpen && (
          <div className="w-64 shrink-0 h-full min-h-0">
            <NodeConfig />
          </div>
        )}
      </div>

      <div
        className={cn(
          "shrink-0 border-t border-border transition-all",
          logExpanded ? "h-64" : "h-8",
        )}
      >
        {logExpanded ? (
          <ExecutionLog />
        ) : (
          <button
            className="flex items-center gap-2 w-full h-8 px-3 text-[11px] text-muted-foreground hover:bg-accent transition-colors"
            onClick={() => setLogExpanded(true)}
          >
            <IconTerminal2 className="h-3.5 w-3.5" />
            {t.title}
            <IconChevronUp className="h-3 w-3 ml-auto" />
          </button>
        )}
      </div>
    </div>
  );
}
