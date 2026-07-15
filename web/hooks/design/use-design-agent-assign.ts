"use client";

import { useCallback, useMemo } from "react";
import { useDesignAgents } from "@/hooks/design/use-design-agents";

const META_AGENT_PROFILE = "agent_profile_id";

/**
 * Manage which design agent profile is assigned to a project.
 *
 * Simplified for workbench — the full session-switching logic
 * (kanban metadata, WebSocket session.launch, performLayoutSwitch)
 * will be added when the task/session system is ported.
 */
export function useDesignAgentAssign(
  taskId: string | null,
  workspaceId: string | undefined,
) {
  const { agents } = useDesignAgents(workspaceId);

  /** Current effective agent profile id. Falls back to first available agent. */
  const value = useMemo(() => {
    if (agents.length === 0) return undefined;
    return agents[0]?.id;
  }, [agents]);

  const onChange = useCallback(
    async (_profileId: string) => {
      if (!taskId) return;
      // Future: persist agent assignment via API and switch session
    },
    [taskId],
  );

  return { value, onChange, agents };
}
