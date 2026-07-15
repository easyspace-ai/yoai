"use client";

import { useCallback, useEffect, useState } from "react";
import { IconArrowLeft, IconRobot, IconLoader } from "@tabler/icons-react";
import { Button } from "@workbench/ui/button";
import { listDesignAgents, type DesignAgentProfile } from "@/lib/design/design-agents-api";
import { useDockviewStore } from "@/lib/layout/dockview-store";

const DEFAULT_WORKSPACE_ID = "default";

export default function DesignAgentsPage() {
  const [agents, setAgents] = useState<DesignAgentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const backToDesign = useDockviewStore((s) => s.backToDesign);

  const refetch = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listDesignAgents(DEFAULT_WORKSPACE_ID);
      setAgents(res.agents ?? []);
    } catch {
      setAgents([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center gap-2 h-10 px-3 border-b border-border shrink-0">
        <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={backToDesign}>
          <IconArrowLeft className="h-3.5 w-3.5" />
          Back
        </Button>
        <IconRobot className="h-4 w-4 text-muted-foreground" />
        <span className="text-sm font-semibold">Design Agents</span>
      </div>
      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <IconLoader className="h-4 w-4 animate-spin" />
            Loading agents...
          </div>
        ) : agents.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No design agents yet. Complete design setup to seed agent roles.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {agents.map((agent) => (
              <div
                key={agent.id}
                className="rounded-lg border border-border p-4 transition-colors hover:border-primary/50 cursor-pointer"
                onClick={() => {
                  // Future: navigate to agent detail
                }}
              >
                <div className="flex items-center gap-2">
                  <span className="text-lg">{agent.icon || "🤖"}</span>
                  <div>
                    <p className="text-sm font-medium">{agent.name}</p>
                    <p className="text-xs text-muted-foreground">{agent.role || "design"}</p>
                  </div>
                </div>
                {agent.custom_prompt && (
                  <p className="mt-2 text-xs text-muted-foreground line-clamp-3">
                    {agent.custom_prompt}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
