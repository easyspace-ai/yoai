"use client";

import { useCallback, useEffect, useState } from "react";
import { useDockviewStore } from "@/lib/layout/dockview-store";
import { listDesignAgents, type DesignAgentProfile } from "@/lib/design/design-agents-api";

/**
 * Fetch the list of design-specialized agent profiles for the current workspace.
 * Only fetches when the user is inside the Design surface.
 */
export function useDesignAgents(workspaceId: string | undefined) {
  const activePanel = useDockviewStore((s) => s.activePanel);
  const inDesign = activePanel === "design" || activePanel === "design-project";
  const [agents, setAgents] = useState<DesignAgentProfile[]>([]);

  const reload = useCallback(async () => {
    if (!inDesign || !workspaceId) {
      setAgents([]);
      return;
    }
    try {
      const res = await listDesignAgents(workspaceId);
      setAgents(res.agents ?? []);
    } catch {
      setAgents([]);
    }
  }, [inDesign, workspaceId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { agents, reload, enabled: inDesign && !!workspaceId };
}
