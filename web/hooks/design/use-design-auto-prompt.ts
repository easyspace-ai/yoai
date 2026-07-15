"use client";

import { useEffect, useRef } from "react";
import { takeDesignProjectBrief } from "@/lib/design/design-auto-prompt";

/**
 * Sends a stashed design brief once when the task session is first ensured.
 *
 * In workbench, the session launch is handled by the chat store. This hook
 * monitors for the first ready moment and dispatches the brief via the
 * active chat session when available.
 */
export function useDesignAutoPrompt(taskId: string, projectId: string) {
  const sentRef = useRef(false);

  useEffect(() => {
    if (!taskId || !projectId || sentRef.current) return;
    const brief = takeDesignProjectBrief(projectId);
    if (!brief) return;
    sentRef.current = true;

    // Future: dispatch brief to chat session via chat-store
    // For now, the brief is consumed once and cleared from sessionStorage.
    // The actual session auto-prompt will be wired when the chat session
    // system is fully integrated.
  }, [taskId, projectId]);
}
