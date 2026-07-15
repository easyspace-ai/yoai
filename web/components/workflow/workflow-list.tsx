"use client";

import { useState, useEffect } from "react";
import { cn } from "@workbench/ui/utils";
import { Button } from "@workbench/ui/button";
import { Input } from "@workbench/ui/input";
import { Badge } from "@workbench/ui/badge";
import { useWorkflowStore } from "@/stores/workflow-store";
import { useI18n } from "@/lib/i18n";
import {
  IconPlus,
  IconTrash,
  IconPlayerPlay,
  IconGitBranch,
  IconClock,
  IconDots,
} from "@tabler/icons-react";

export function WorkflowList() {
  const {
    workflows,
    selectedWorkflowId,
    loadWorkflows,
    createWorkflow,
    selectWorkflow,
    deleteWorkflow,
    runWorkflow,
  } = useWorkflowStore();
  const t = useI18n().workflow.workflowList;

  useEffect(() => {
    loadWorkflows();
  }, [loadWorkflows]);

  const [newName, setNewName] = useState("");
  const [showNew, setShowNew] = useState(false);

  const handleCreate = () => {
    if (!newName.trim()) return;
    createWorkflow(newName.trim());
    setNewName("");
    setShowNew(false);
  };

  return (
    <div className="flex flex-col h-full min-h-0 border-r border-border">
      <div className="flex items-center justify-between h-8 px-2 border-b border-border shrink-0">
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
          {t.workflows}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-5 w-5"
          onClick={() => setShowNew(true)}
        >
          <IconPlus className="h-3 w-3" />
        </Button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {workflows.length === 0 && !showNew && (
          <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
            <IconGitBranch className="h-6 w-6 text-muted-foreground/40 mb-1" />
            <p className="text-[11px] text-muted-foreground">{t.noWorkflows}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-2 h-7 text-xs"
              onClick={() => setShowNew(true)}
            >
              <IconPlus className="h-3 w-3" />
              {t.newWorkflow}
            </Button>
          </div>
        )}

        {showNew && (
          <div className="flex items-center gap-1 px-2 py-1.5">
            <Input
              className="h-7 text-xs"
              placeholder={t.workflowName}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreate();
                if (e.key === "Escape") setShowNew(false);
              }}
              autoFocus
            />
            <Button size="sm" className="h-7 text-xs" onClick={handleCreate}>
              {t.add}
            </Button>
          </div>
        )}

        {workflows.map((wf) => {
          const isSelected = selectedWorkflowId === wf.id;
          return (
            <div key={wf.id} className="group flex items-center mx-1">
              <button
                className={cn(
                  "flex items-center gap-2 flex-1 h-8 px-2 text-xs min-w-0 rounded-sm transition-colors text-left",
                  isSelected
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
                onClick={() => selectWorkflow(wf.id)}
              >
                <IconGitBranch className="h-3.5 w-3.5 shrink-0" />
                <span className="flex-1 truncate">{wf.name}</span>
                {wf.enabled && (
                  <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                    {t.on}
                  </Badge>
                )}
              </button>
              <button
                className="p-0.5 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all mr-1"
                onClick={() => deleteWorkflow(wf.id)}
              >
                <IconTrash className="h-3 w-3" />
              </button>
            </div>
          );
        })}
      </div>

      {selectedWorkflowId && (
        <div className="h-9 flex items-center px-2 border-t border-border shrink-0 gap-1">
          <Button
            variant="default"
            size="sm"
            className="h-7 text-xs gap-1.5 flex-1"
            onClick={runWorkflow}
          >
            <IconPlayerPlay className="h-3 w-3" />
            {t.run}
          </Button>
        </div>
      )}
    </div>
  );
}
