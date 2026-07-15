"use client";

import { useCallback } from "react";
import {
  DockviewDefaultTab,
  type IDockviewPanelHeaderProps,
} from "dockview-react";

/**
 * Custom tab component for knowledge editor panels.
 *
 * - Double-click the tab to maximize/restore the panel.
 * - Wraps DockviewDefaultTab for built-in close button and drag behavior.
 */
export function KbPanelTab(props: IDockviewPanelHeaderProps) {
  const { api } = props;

  const onDoubleClick = useCallback(() => {
    if (api.isMaximized()) {
      api.exitMaximized();
    } else {
      api.maximize();
    }
  }, [api]);

  return (
    <div
      className="flex h-full items-center group"
      onDoubleClick={onDoubleClick}
    >
      <DockviewDefaultTab {...props} />
    </div>
  );
}

/** Available panel types that can be added via the "+" menu. */
export const KB_ADDABLE_PANELS = [
  { id: "files", label: "Files" },
  { id: "editor", label: "Editor" },
  { id: "graph", label: "Graph" },
  { id: "backlinks", label: "Backlinks" },
] as const;
