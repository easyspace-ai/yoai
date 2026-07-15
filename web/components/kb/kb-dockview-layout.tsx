"use client";

import { useCallback } from "react";
import {
  DockviewReact,
  type DockviewReadyEvent,
  type DockviewApi,
} from "dockview-react";
import { KbPanelContent } from "@/components/kb/kb-panel-content";
import { KbPanelTab } from "@/components/kb/kb-panel-tab";
import {
  KbLeftHeaderActions,
  KbRightHeaderActions,
} from "@/components/kb/kb-header-actions";

const TAB_ORDER = ["graph", "backlinks"] as const;

const TAB_META: Record<string, string> = {
  files: "Files",
  editor: "Editor",
  graph: "Graph",
  backlinks: "Backlinks",
};

function buildDefaultLayout(api: DockviewApi) {
  // Skip if already initialized (e.g. React StrictMode double-mount)
  if (api.getPanel("files")) return;

  // Left column: Files (pinned)
  api.addPanel({
    id: "files",
    component: "kb-panel",
    title: TAB_META.files,
    params: { panelType: "files" },
  });

  // Center: Editor (main work area)
  api.addPanel({
    id: "editor",
    component: "kb-panel",
    title: TAB_META.editor,
    position: { direction: "right", referencePanel: "files" },
    params: { panelType: "editor" },
  });

  // Right column: Graph as the first panel in the right group
  api.addPanel({
    id: "graph",
    component: "kb-panel",
    title: TAB_META.graph,
    position: { direction: "right", referencePanel: "editor" },
    params: { panelType: "graph" },
  });

  // Add remaining panels as tabs in the same right group
  TAB_ORDER.slice(1).forEach((id) => {
    api.addPanel({
      id,
      component: "kb-panel",
      title: TAB_META[id] || id,
      position: { referencePanel: "graph" },
      params: { panelType: id },
    });
  });
}

/**
 * Knowledge editor dockview layout using DockviewReact.
 *
 * Layout: Files (left) | Editor (center) | Graph / Backlinks (right, tabbed).
 *
 * Features:
 * - Panels can be dragged to split left/right/above/below
 * - Column widths are resizable
 * - Double-click a tab to maximize/restore the panel
 * - Each group header has: maximize, split-right, split-down, close buttons
 * - "+" button on the left of each group header to add panels
 */
export function KbDockviewLayout() {
  const onReady = useCallback((event: DockviewReadyEvent) => {
    buildDefaultLayout(event.api);
  }, []);

  return (
    <div className="absolute inset-0">
      <DockviewReact
        onReady={onReady}
        className="dockview-theme-workbench h-full w-full"
        components={{
          "kb-panel": KbPanelContent,
        }}
        defaultTabComponent={KbPanelTab}
        leftHeaderActionsComponent={KbLeftHeaderActions}
        rightHeaderActionsComponent={KbRightHeaderActions}
      />
    </div>
  );
}
