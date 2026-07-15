"use client";

import { useEffect, useRef } from "react";
import { cn } from "@workbench/ui/utils";
import {
  IconLayoutSidebarRight,
  IconLayoutSidebarLeftCollapse,
  IconX,
  IconSquareX,
  IconColumns2,
} from "@tabler/icons-react";
import type { PanelId, SplitDirection } from "@/lib/layout/dockview-store";

export interface TabContextMenuState {
  visible: boolean;
  x: number;
  y: number;
  panelId: PanelId;
}

interface TabContextMenuProps {
  state: TabContextMenuState;
  onClose: () => void;
  onSplit: (direction: SplitDirection) => void;
  onClosePanel: () => void;
  onCloseOthers: () => void;
  onCloseAll: () => void;
}

export function TabContextMenu({
  state,
  onClose,
  onSplit,
  onClosePanel,
  onCloseOthers,
  onCloseAll,
}: TabContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!state.visible) return;

    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    // Delay to avoid the contextmenu event itself triggering the click handler
    const timer = setTimeout(() => {
      document.addEventListener("click", handleClick);
      document.addEventListener("contextmenu", handleClick);
      document.addEventListener("keydown", handleKey);
    }, 0);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", handleClick);
      document.removeEventListener("contextmenu", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [state.visible, onClose]);

  if (!state.visible) return null;

  // Clamp position within viewport
  const menuWidth = 200;
  const menuHeight = 180;
  const x = Math.min(state.x, window.innerWidth - menuWidth - 8);
  const y = Math.min(state.y, window.innerHeight - menuHeight - 8);

  const menuItems = [
    {
      label: "Split Right",
      icon: IconLayoutSidebarRight,
      action: () => onSplit("right"),
    },
    {
      label: "Split Down",
      icon: IconLayoutSidebarLeftCollapse,
      action: () => onSplit("below"),
    },
    { type: "separator" as const },
    {
      label: "Close",
      icon: IconX,
      action: onClosePanel,
    },
    {
      label: "Close Others",
      icon: IconColumns2,
      action: onCloseOthers,
    },
    {
      label: "Close All",
      icon: IconSquareX,
      action: onCloseAll,
    },
  ];

  return (
    <div
      ref={menuRef}
      className="fixed z-50 min-w-[180px] rounded-md border border-border bg-popover p-1 shadow-md"
      style={{ left: x, top: y }}
    >
      {menuItems.map((item, i) => {
        if ("type" in item && item.type === "separator") {
          return <div key={i} className="my-1 h-px bg-border" />;
        }
        const menuItem = item as { label: string; icon: React.ElementType; action: () => void };
        const Icon = menuItem.icon;
        return (
          <button
            key={i}
            className={cn(
              "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-xs text-popover-foreground",
              "hover:bg-accent hover:text-accent-foreground transition-colors",
            )}
            onClick={(e) => {
              e.stopPropagation();
              menuItem.action();
              onClose();
            }}
          >
            <Icon className="h-3.5 w-3.5 text-muted-foreground" />
            {menuItem.label}
          </button>
        );
      })}
    </div>
  );
}
