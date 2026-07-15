"use client";

import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import {
  DockviewReact,
  DockviewReadyEvent,
  type IDockviewPanelProps,
  type DockviewApi,
} from "dockview-react";
import { cn } from "@workbench/ui/utils";
import { ThemeProvider } from "@/components/theme-provider";
import { CommandPalette } from "@/components/shell/command-palette";
import { StatusBar } from "@/components/shell/status-bar";
import {
  IconMessage,
  IconBook,
  IconRss,
  IconGitBranch,
  IconPencil,
  IconUsers,
  IconPalette,
  IconSettings,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebar,
  IconPlus,
  IconArrowsSplit,
} from "@tabler/icons-react";
import {
  useDockviewStore,
  type PanelId,
  type SplitDirection,
  PANEL_META,
} from "@/lib/layout/dockview-store";
import { WORKBENCH_PANELS } from "@/lib/layout/panel-registry";
import { useI18n } from "@/lib/i18n";
import { useDockviewURLSync } from "@/hooks/use-dockview-url-sync";

// Lazy-load the fullscreen design project page
const DesignProjectFullscreenPage = lazy(
  () => import("@/app/design/projects/[id]/page"),
);

const NAV_ICONS = {
  chat: IconMessage,
  knowledge: IconBook,
  feed: IconRss,
  workflow: IconGitBranch,
  writing: IconPencil,
  agents: IconUsers,
  design: IconPalette,
  settings: IconSettings,
} as const satisfies Partial<Record<PanelId, React.ElementType>>;

const NAV_IDS = ["chat", "knowledge", "feed", "workflow", "writing", "agents", "design"] as const;

/**
 * Panel content wrapper renders the lazy-loaded page component inside a dockview panel.
 */
function PanelContent(props: IDockviewPanelProps) {
  const panelId = props.api.id as PanelId;
  const agentDetailId = useDockviewStore((s) => s.agentDetailId);
  const designProjectId = useDockviewStore((s) => s.designProjectId);
  const t = useI18n().chat;
  const def = WORKBENCH_PANELS[panelId];

  if (!def) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        {t.unknownPanel}: {panelId}
      </div>
    );
  }

  const Component = def.component;
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center h-full">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      }
    >
      <div className="h-full overflow-auto">
        <Component
          agentDetailId={agentDetailId}
          params={panelId === "design-project" ? { id: designProjectId || undefined } : undefined}
        />
      </div>
    </Suspense>
  );
}

/**
 * Side navigation bar that replaces AppSidebar in dockview mode.
 * Supports drag-to-split, right-click context menu, and collapse/expand.
 */
function DockviewSidebar() {
  const activePanel = useDockviewStore((s) => s.activePanel);
  const openPanel = useDockviewStore((s) => s.openPanel);
  const i18n = useI18n();
  const topbarT = i18n.shell.topbar;
  const sidebarT = i18n.shell.dockviewSidebar;

  // Collapse/expand state
  const [collapsed, setCollapsed] = useState(false);

  // Right-click context menu state
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    panelId: PanelId;
  } | null>(null);

  const handleDragStart = useCallback(
    (e: React.DragEvent, panelId: PanelId) => {
      e.dataTransfer.setData("application/workbench-panel", panelId);
      e.dataTransfer.effectAllowed = "move";
    },
    [],
  );

  const handleContextMenu = useCallback(
    (e: React.MouseEvent, panelId: PanelId) => {
      e.preventDefault();
      setCtxMenu({ x: e.clientX, y: e.clientY, panelId });
    },
    [],
  );

  // Close context menu on any click outside
  useEffect(() => {
    if (!ctxMenu) return;
    const handler = () => setCtxMenu(null);
    window.addEventListener("click", handler, { once: true });
    return () => window.removeEventListener("click", handler);
  }, [ctxMenu]);

  const handleOpenInNewTab = useCallback(() => {
    if (!ctxMenu) return;
    openPanel(ctxMenu.panelId);
    setCtxMenu(null);
  }, [ctxMenu, openPanel]);

  const handleOpenSplitRight = useCallback(() => {
    if (!ctxMenu) return;
    openPanel(ctxMenu.panelId, { split: "right" });
    setCtxMenu(null);
  }, [ctxMenu, openPanel]);

  const sidebarWidth = collapsed ? "w-0 border-r-0" : "w-14";

  return (
    <>
      <aside
        className={cn(
          "h-full border-r border-border bg-sidebar flex flex-col items-center py-2 gap-1 shrink-0",
          "transition-[width] duration-200 ease-out overflow-hidden",
          sidebarWidth,
        )}
      >
        {NAV_IDS.map((id) => {
          const Icon = NAV_ICONS[id];
          const isActive = activePanel === id;
          const label = topbarT[id as keyof typeof topbarT] as string;
          return (
            <button
              key={id}
              onClick={() => openPanel(id)}
              onContextMenu={(e) => handleContextMenu(e, id)}
              draggable
              onDragStart={(e) => handleDragStart(e, id)}
              className={cn(
                "flex items-center justify-center w-10 h-10 rounded-lg transition-colors cursor-grab active:cursor-grabbing",
                "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                isActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-muted-foreground",
              )}
              title={`${label}${sidebarT.dragToSplit}`}
            >
              <Icon className="h-5 w-5 shrink-0" />
            </button>
          );
        })}

        {/* Spacer pushes settings and collapse to bottom */}
        <div className="flex-1" />

        {/* Collapse/expand toggle */}
        <button
          onClick={() => setCollapsed((c) => !c)}
          className={cn(
            "flex items-center justify-center w-10 h-10 rounded-lg transition-colors mb-0.5",
            "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            "text-muted-foreground",
          )}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <IconLayoutSidebar className="h-4 w-4" />
          ) : (
            <IconLayoutSidebarLeftCollapse className="h-4 w-4" />
          )}
        </button>

        {/* Settings button at bottom */}
        <button
          onClick={() => openPanel("settings")}
          onContextMenu={(e) => handleContextMenu(e, "settings")}
          draggable
          onDragStart={(e) => handleDragStart(e, "settings")}
          className={cn(
            "flex items-center justify-center w-10 h-10 rounded-lg transition-colors mb-1 cursor-grab active:cursor-grabbing",
            "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            activePanel === "settings"
              ? "bg-sidebar-accent text-sidebar-accent-foreground"
              : "text-muted-foreground",
          )}
          title={sidebarT.settings}
        >
          <IconSettings className="h-5 w-5 shrink-0" />
        </button>
      </aside>

      {/* Expand button when sidebar is collapsed */}
      {collapsed && (
        <button
          onClick={() => setCollapsed(false)}
          className="absolute left-0 top-2 z-10 flex items-center justify-center w-8 h-8 rounded-r-lg bg-sidebar border border-border border-l-0 text-muted-foreground hover:text-foreground hover:bg-sidebar-accent transition-colors"
          title="Expand sidebar"
        >
          <IconLayoutSidebar className="h-4 w-4" />
        </button>
      )}

      {/* Right-click context menu */}
      {ctxMenu && (
        <div
          className="fixed z-50 min-w-[160px] rounded-md border border-border bg-popover p-1 shadow-md"
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
        >
          <button
            onClick={handleOpenInNewTab}
            className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-xs text-popover-foreground hover:bg-accent hover:text-accent-foreground"
          >
            <IconPlus className="h-3.5 w-3.5" />
            Open in new tab
          </button>
          <button
            onClick={handleOpenSplitRight}
            className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-xs text-popover-foreground hover:bg-accent hover:text-accent-foreground"
          >
            <IconArrowsSplit className="h-3.5 w-3.5" />
            Open split to right
          </button>
        </div>
      )}
    </>
  );
}

export default function WorkbenchDockviewLayout() {
  // Initialize store from URL and listen for back/forward navigation
  useDockviewURLSync();

  const dockviewApi = useRef<DockviewApi | null>(null);
  const activePanel = useDockviewStore((s) => s.activePanel);
  const designProjectId = useDockviewStore((s) => s.designProjectId);
  const pendingSplit = useDockviewStore((s) => s.pendingSplit);
  const clearPendingSplit = useDockviewStore((s) => s.clearPendingSplit);
  const setActivePanel = useDockviewStore((s) => s.setActivePanel);
  const closePanel = useDockviewStore((s) => s.closePanel);
  const openPanel = useDockviewStore((s) => s.openPanel);

  // Keep a ref to activePanel for keyboard shortcut closure
  const activePanelRef = useRef(activePanel);
  activePanelRef.current = activePanel;

  const handleReady = useCallback((event: DockviewReadyEvent) => {
    dockviewApi.current = event.api;

    // Add initial panel
    event.api.addPanel({
      id: "chat",
      component: "panel-content",
      title: PANEL_META.chat.title,
    });

    // Sync dockview events → Zustand
    event.api.onDidRemovePanel((e) => {
      closePanel(e.id as PanelId);
    });
    event.api.onDidActivePanelChange((e) => {
      if (e?.id) {
        setActivePanel(e.id as PanelId);
      }
    });
  }, [closePanel, setActivePanel]);

  // Consume pending split from store
  useEffect(() => {
    if (!pendingSplit || !dockviewApi.current) return;
    // In fullscreen mode the dockview is unmounted — discard pending split
    if (designProjectId) {
      clearPendingSplit();
      return;
    }
    const api = dockviewApi.current;
    const { panel, direction, referencePanel } = pendingSplit;

    const refPanel = api.getPanel(referencePanel);
    if (refPanel) {
      const newPanel = api.addPanel({
        id: panel,
        component: "panel-content",
        title: PANEL_META[panel]?.title || panel,
        position: { direction, referencePanel },
      });
      newPanel.api.setSize({ width: 100, height: 100 });
    } else {
      api.addPanel({
        id: panel,
        component: "panel-content",
        title: PANEL_META[panel]?.title || panel,
      });
    }

    clearPendingSplit();
  }, [pendingSplit, clearPendingSplit, designProjectId]);

  // Sync activePanel changes from store to dockview
  const prevPanel = useRef<PanelId>("chat");
  useEffect(() => {
    if (!dockviewApi.current) return;
    // In fullscreen mode the outer dockview is unmounted — skip all API calls
    if (designProjectId) return;
    if (activePanel === prevPanel.current) return;
    prevPanel.current = activePanel;

    const api = dockviewApi.current;
    const existing = api.getPanel(activePanel);
    if (existing) {
      existing.focus();
    } else {
      const panel = api.addPanel({
        id: activePanel,
        component: "panel-content",
        title: PANEL_META[activePanel]?.title || activePanel,
      });
      panel.api.setSize({ width: 100, height: 100 });
    }
  }, [activePanel, designProjectId]);

  // Keyboard shortcuts (only active in normal dockview mode, not fullscreen)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const api = dockviewApi.current;
      // Skip shortcuts when in fullscreen mode (outer dockview unmounted)
      if (!api || designProjectId) return;

      const mod = e.metaKey || e.ctrlKey;

      // Ctrl+\: Split active panel to the right
      if (mod && e.key === "\\") {
        e.preventDefault();
        const currentActive = activePanelRef.current;
        const activeDvPanel = api.getPanel(currentActive);
        if (activeDvPanel) {
          api.addPanel({
            id: currentActive + "-split",
            component: "panel-content",
            title: PANEL_META[currentActive]?.title || currentActive,
            position: { direction: "right", referencePanel: currentActive },
          });
        }
      }

      // Ctrl+W: Close active panel
      if (mod && e.key === "w") {
        e.preventDefault();
        const currentActive = activePanelRef.current;
        const activeDvPanel = api.getPanel(currentActive);
        if (activeDvPanel) {
          activeDvPanel.api.close();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [designProjectId]);

  // Handle drop from sidebar drag
  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      const panelId = e.dataTransfer.getData("application/workbench-panel") as PanelId;
      if (!panelId) return;
      e.preventDefault();

      const api = dockviewApi.current;
      if (!api) return;

      // Determine drop position relative to the container
      const container = e.currentTarget as HTMLElement;
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      // Determine split direction based on drop zone
      const relX = x / rect.width;
      const relY = y / rect.height;

      let direction: SplitDirection = "right";
      if (relY < 0.25) direction = "above";
      else if (relY > 0.75) direction = "below";
      else if (relX < 0.25) direction = "left";
      else if (relX > 0.75) direction = "right";

      openPanel(panelId, { split: direction });
    },
    [openPanel],
  );

  return (
    <ThemeProvider>
      {designProjectId ? (
        /* Fullscreen design project editor — no sidebar, no outer dockview */
        <div className="flex h-screen min-h-0 w-full overflow-hidden" suppressHydrationWarning>
          <Suspense
            fallback={
              <div className="flex items-center justify-center h-full w-full">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              </div>
            }
          >
            <DesignProjectFullscreenPage />
          </Suspense>
        </div>
      ) : (
        /* Normal dockview layout with sidebar */
        <div className="flex h-screen min-h-0 w-full overflow-hidden" suppressHydrationWarning>
          <DockviewSidebar />
          <div className="flex-1 min-w-0 min-h-0 flex flex-col">
            <div
              className="flex-1 min-h-0"
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("application/workbench-panel")) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                }
              }}
              onDrop={handleDrop}
            >
              <DockviewReact
                onReady={handleReady}
                className="dockview-theme-workbench"
                components={{
                  "panel-content": PanelContent,
                }}
              />
            </div>
            <StatusBar />
          </div>
        </div>
      )}
      <CommandPalette />
    </ThemeProvider>
  );
}
