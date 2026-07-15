"use client";

import { useCallback, type ReactNode } from "react";
import {
  DockviewReact,
  type DockviewReadyEvent,
  type DockviewApi,
} from "dockview-react";
import { DesignPanelContent } from "@/components/design/design-panel-content";
import { DesignPanelTab } from "@/components/design/design-panel-tab";
import {
  DesignLeftHeaderActions,
  DesignRightHeaderActions,
} from "@/components/design/design-header-actions";

const TAB_ORDER = ["files", "changes", "browser", "data", "visual-edit"] as const;

const TAB_META: Record<string, string> = {
  files: "Files",
  changes: "Changes",
  browser: "Browser",
  data: "Data",
  "visual-edit": "Design",
};

function buildDefaultLayout(api: DockviewApi) {
  // Skip if already initialized (e.g. React StrictMode double-mount)
  if (api.getPanel("chat")) return;

  // Left column: Chat (fixed)
  api.addPanel({
    id: "chat",
    component: "design-panel",
    title: "Chat",
    params: { panelType: "chat" },
  });

  // Right column: first panel pinned, rest as tabs in the same group
  api.addPanel({
    id: "files",
    component: "design-panel",
    title: TAB_META.files,
    position: { direction: "right", referencePanel: "chat" },
    params: { panelType: "files" },
  });

  // Add remaining panels as tabs in the same group
  TAB_ORDER.slice(1).forEach((id) => {
    api.addPanel({
      id,
      component: "design-panel",
      title: TAB_META[id] || id,
      position: { referencePanel: "files" },
      params: { panelType: id },
    });
  });
}

/**
 * Design editor dockview layout with real DockviewReact.
 *
 * Layout: Chat (left) | Files / Changes / Browser / Data / Design (right, tabbed).
 *
 * Features:
 * - Panels can be dragged to split left/right/above/below
 * - Column widths are resizable
 * - Double-click a tab to maximize/restore the panel
 * - Each group header has: maximize, split-right, split-down, close buttons
 * - "+" button on the left of each group header to add panels
 */
export function DesignDockviewLayout({
  chatPanel: _chatPanel,
  workspaceId: _workspaceId,
}: {
  chatPanel?: ReactNode;
  workspaceId: string;
}) {
  const onReady = useCallback((event: DockviewReadyEvent) => {
    buildDefaultLayout(event.api);
  }, []);

  return (
    <div className="absolute inset-0">
      <DockviewReact
        onReady={onReady}
        className="dockview-theme-workbench h-full w-full"
        components={{
          "design-panel": DesignPanelContent,
        }}
        defaultTabComponent={DesignPanelTab}
        leftHeaderActionsComponent={DesignLeftHeaderActions}
        rightHeaderActionsComponent={DesignRightHeaderActions}
      />
    </div>
  );
}
