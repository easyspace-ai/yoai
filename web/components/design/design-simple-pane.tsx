"use client";

import { DesignDockviewLayout } from "@/components/design/design-dockview-layout";
import type { DesignProject } from "@/lib/design/design-api";

type DesignSimplePaneProps = {
  project: DesignProject | null;
  workspaceId: string;
  advanced?: boolean;
};

/** Simple mode: two-column layout — chat on the left, editor tabs on the right. */
export function DesignSimplePane({
  project: _project,
  workspaceId,
  advanced: _advanced,
}: DesignSimplePaneProps) {
  return (
    <DesignDockviewLayout
      workspaceId={workspaceId}
    />
  );
}
