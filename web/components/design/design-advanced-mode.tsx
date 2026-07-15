"use client";

import type { DesignProject } from "@/lib/design/design-api";
import { DesignDockviewLayout } from "@/components/design/design-dockview-layout";

/** Advanced editor mode with chat session + dockview layout.
 *
 *  The chat session will connect to a design agent once the session
 *  subsystem is integrated (Phase 5).  Until then the left panel renders
 *  a placeholder and the dockview hosts Files / Browser / Changes tabs.
 */
export function DesignAdvancedMode({
  project: _project,
  workspaceId,
}: {
  project: DesignProject | null;
  workspaceId: string;
}) {
  return (
    <DesignDockviewLayout
      workspaceId={workspaceId}
      /* chatPanel={...} — to be wired when session system is ready */
    />
  );
}
