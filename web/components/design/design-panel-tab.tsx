"use client";

import { useCallback } from "react";
import {
  DockviewDefaultTab,
  type IDockviewPanelHeaderProps,
} from "dockview-react";

/**
 * Custom tab component for design editor panels.
 *
 * - Double-click the tab to maximize/restore the panel.
 * - Wraps DockviewDefaultTab for built-in close button and drag behavior.
 */
export function DesignPanelTab(props: IDockviewPanelHeaderProps) {
  const { api } = props;

  // Double-click to toggle maximize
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
export const ADDABLE_PANELS = [
  { id: "files", label: "Files" },
  { id: "changes", label: "Changes" },
  { id: "browser", label: "Browser" },
  { id: "data", label: "Data" },
  { id: "visual-edit", label: "Design" },
] as const;
