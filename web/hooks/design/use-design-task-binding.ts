"use client";

import { useEffect } from "react";
import { useDockviewStore } from "@/lib/layout/dockview-store";

/**
 * Wire a design project into the workbench navigation state.
 * When a taskId is provided, the project is treated as "bound" for session routing.
 *
 * Simplified for workbench — the full task/session binding will be
 * implemented when the session system is ported.
 */
export function useDesignTaskBinding(taskId: string | null | undefined) {
  const activePanel = useDockviewStore((s) => s.activePanel);

  useEffect(() => {
    if (!taskId || activePanel !== "design-project") return;
    // Future: bind task to active session store
  }, [taskId, activePanel]);

  return {
    taskId: taskId ?? null,
    hasTask: Boolean(taskId),
    isBound: activePanel === "design-project" && Boolean(taskId),
  };
}
