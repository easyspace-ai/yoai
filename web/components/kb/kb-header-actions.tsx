"use client";

import { useCallback, useState } from "react";
import type { IDockviewHeaderActionsProps } from "dockview-react";
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconLayoutColumns,
  IconLayoutRows,
  IconPlus,
  IconX,
} from "@tabler/icons-react";
import { KB_ADDABLE_PANELS } from "@/components/kb/kb-panel-tab";

const ACTION_BTN =
  "h-6 w-6 inline-flex items-center justify-center rounded-[5px] text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer";

const ICON_CLASS = "h-3.5 w-3.5";

/**
 * Right-side header actions: maximize, split right, split down, close group.
 *
 * Rendered in every knowledge editor dockview group header.
 */
export function KbRightHeaderActions(props: IDockviewHeaderActionsProps) {
  const { group, containerApi } = props;

  const [isMaximized, setIsMaximized] = useState(false);

  const handleMaximize = useCallback(() => {
    if (isMaximized) {
      try {
        group.api.exitMaximized?.();
      } catch {
        /* ignore */
      }
      setIsMaximized(false);
    } else {
      try {
        group.api.maximize?.();
      } catch {
        /* ignore */
      }
      setIsMaximized(true);
    }
  }, [group, isMaximized]);

  const handleSplitRight = useCallback(() => {
    containerApi.addGroup({ referenceGroup: group, direction: "right" });
  }, [group, containerApi]);

  const handleSplitDown = useCallback(() => {
    containerApi.addGroup({ referenceGroup: group, direction: "below" });
  }, [group, containerApi]);

  const handleCloseGroup = useCallback(() => {
    for (const panel of [...group.panels]) {
      containerApi.removePanel(panel);
    }
  }, [group, containerApi]);

  // Files group (the left "files" group shouldn't be closable)
  const isFilesGroup = group.panels.some(
    (p) => p.id === "files",
  );

  return (
    <div className="flex items-center gap-0.5 pr-1">
      <button
        type="button"
        className={ACTION_BTN}
        onClick={handleMaximize}
        title={isMaximized ? "Restore" : "Maximize group"}
      >
        {isMaximized ? (
          <IconArrowsMinimize className={ICON_CLASS} />
        ) : (
          <IconArrowsMaximize className={ICON_CLASS} />
        )}
      </button>
      <button
        type="button"
        className={ACTION_BTN}
        onClick={handleSplitRight}
        title="Split right"
      >
        <IconLayoutColumns className={ICON_CLASS} />
      </button>
      <button
        type="button"
        className={ACTION_BTN}
        onClick={handleSplitDown}
        title="Split down"
      >
        <IconLayoutRows className={ICON_CLASS} />
      </button>
      {!isFilesGroup && (
        <button
          type="button"
          className={ACTION_BTN}
          onClick={handleCloseGroup}
          title="Close group"
        >
          <IconX className={ICON_CLASS} />
        </button>
      )}
    </div>
  );
}

/**
 * Left-side header actions: "+" button to add panels.
 *
 * Clicking "+" opens a dropdown with available panel types.
 * Selecting a panel type adds it to the current group.
 */
export function KbLeftHeaderActions(props: IDockviewHeaderActionsProps) {
  const { group, containerApi } = props;
  const [open, setOpen] = useState(false);

  const handleAddPanel = useCallback(
    (panelId: string, label: string) => {
      const existing = containerApi.getPanel(panelId);
      if (existing) {
        existing.focus();
      } else {
        containerApi.addPanel({
          id: panelId,
          component: "kb-panel",
          title: label,
          position: { referenceGroup: group },
          params: { panelType: panelId },
        });
      }
      setOpen(false);
    },
    [group, containerApi],
  );

  return (
    <div className="flex items-center gap-0.5 pl-0.5 relative">
      <button
        type="button"
        className={ACTION_BTN}
        onClick={() => setOpen(!open)}
        title="Add panel"
      >
        <IconPlus className={ICON_CLASS} />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
          />
          <div className="absolute left-0 top-full z-50 mt-1 min-w-[140px] rounded-md border border-border bg-popover p-1 shadow-md">
            {KB_ADDABLE_PANELS.map((p) => (
              <button
                key={p.id}
                onClick={() => handleAddPanel(p.id, p.label)}
                className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-xs text-popover-foreground hover:bg-accent hover:text-accent-foreground"
              >
                {p.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
