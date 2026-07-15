import { create } from "zustand";

/**
 * Update the browser URL without a page reload.
 * Uses history.pushState so back/forward navigation works.
 */
function syncURL(path: string) {
  if (typeof window === "undefined") return;
  const url = path.startsWith("/") ? path : `/${path}`;
  if (window.location.pathname !== url) {
    window.history.pushState(null, "", url);
  }
}

/**
 * Parse the current URL path and return the matching panel id + detail info.
 * Returns null if the path doesn't match a known panel pattern.
 */
function parseURL(): { panel: PanelId; designProjectId?: string; agentDetailId?: string } | null {
  if (typeof window === "undefined") return null;
  const pathname = window.location.pathname;

  // /design/projects/:id
  const designProjectMatch = pathname.match(/^\/design\/projects\/([^/]+)$/);
  if (designProjectMatch) {
    return { panel: "design-project", designProjectId: designProjectMatch[1] };
  }

  // /agents/:id
  const agentMatch = pathname.match(/^\/agents\/([^/]+)$/);
  if (agentMatch) {
    return { panel: "agent-detail", agentDetailId: agentMatch[1] };
  }

  // /:panel
  const panelMatch = pathname.match(/^\/([a-z-]+)$/);
  if (panelMatch) {
    const id = panelMatch[1];
    const validPanels: PanelId[] = ["chat", "knowledge", "feed", "workflow", "writing", "agents", "design", "settings"];
    if (validPanels.includes(id as PanelId)) {
      return { panel: id as PanelId };
    }
  }

  return null;
}

export type PanelId =
  | "chat"
  | "knowledge"
  | "feed"
  | "workflow"
  | "writing"
  | "agents"
  | "agent-detail"
  | "design"
  | "design-project"
  | "settings";

export interface PanelState {
  id: PanelId;
  title: string;
  icon: string;
}

export type SplitDirection = "left" | "right" | "above" | "below";

export interface OpenPanelOptions {
  /** Split direction when adding alongside an existing panel. If omitted, panel replaces or is added to the main group. */
  split?: SplitDirection;
  /** Which existing panel to split from. Defaults to the active panel. */
  referencePanel?: PanelId;
}

export const PANEL_META: Record<PanelId, { title: string; icon: string }> = {
  chat: { title: "Chat", icon: "MessageSquare" },
  knowledge: { title: "Knowledge", icon: "BookOpen" },
  feed: { title: "Feed", icon: "Rss" },
  workflow: { title: "Workflow", icon: "GitBranch" },
  writing: { title: "Writing", icon: "PenLine" },
  agents: { title: "Agents", icon: "Users" },
  "agent-detail": { title: "Agent Detail", icon: "Bot" },
  design: { title: "Design", icon: "Palette" },
  "design-project": { title: "Design Project", icon: "Globe" },
  settings: { title: "Settings", icon: "Settings" },
};

interface DockviewStore {
  activePanel: PanelId;
  openPanels: PanelId[];
  agentDetailId: string | null;
  designProjectId: string | null;
  /** Pending split request — consumed by DockviewLayout */
  pendingSplit: { panel: PanelId; direction: SplitDirection; referencePanel: PanelId } | null;
  setActivePanel: (panel: PanelId) => void;
  openPanel: (panel: PanelId, options?: OpenPanelOptions) => void;
  closePanel: (panel: PanelId) => void;
  closeOtherPanels: (panel: PanelId) => void;
  closeAllPanels: () => void;
  setAgentDetailId: (id: string | null) => void;
  setDesignProjectId: (id: string | null) => void;
  clearPendingSplit: () => void;
  /** Navigate to agent detail: set the ID + open the agent-detail panel + sync URL */
  navigateToAgent: (id: string) => void;
  /** Go back from agent detail to agents list + sync URL */
  backToAgents: () => void;
  /** Navigate to design project detail + sync URL */
  navigateToDesignProject: (id: string, workspaceId?: string) => void;
  /** Go back from design project to design list + sync URL */
  backToDesign: () => void;
  /** Initialize store state from the current URL (call on app startup) */
  initFromURL: () => void;
  /** Set all panels from URL restoration (used by popstate handler) */
  restoreFromURL: (panel: PanelId, detail?: { designProjectId?: string; agentDetailId?: string }) => void;
}

export const useDockviewStore = create<DockviewStore>((set, get) => ({
  activePanel: "chat",
  openPanels: ["chat"],
  agentDetailId: null,
  designProjectId: null,
  pendingSplit: null,
  setActivePanel: (panel) => set({ activePanel: panel }),
  openPanel: (panel, options) => {
    const { openPanels, activePanel } = get();
    if (!openPanels.includes(panel)) {
      set({ openPanels: [...openPanels, panel] });
    }
    // If a split is requested, set a pending split that the layout will consume
    if (options?.split) {
      set({
        activePanel: panel,
        pendingSplit: {
          panel,
          direction: options.split,
          referencePanel: options.referencePanel || activePanel,
        },
      });
    } else {
      set({ activePanel: panel });
    }
    // Sync URL for top-level panels (not sub-detail panels like design-project/agent-detail)
    const topLevelPanels: PanelId[] = ["chat", "knowledge", "feed", "workflow", "writing", "agents", "design", "settings"];
    if (topLevelPanels.includes(panel)) {
      syncURL(`/${panel}`);
    }
  },
  closePanel: (panel) => {
    const { openPanels, activePanel } = get();
    const next = openPanels.filter((p) => p !== panel);
    set({
      openPanels: next,
      activePanel: activePanel === panel ? next[next.length - 1] || "chat" : activePanel,
    });
  },
  closeOtherPanels: (panel) => {
    set({ openPanels: [panel], activePanel: panel as PanelId });
  },
  closeAllPanels: () => {
    set({ openPanels: [], activePanel: "chat" });
  },
  setAgentDetailId: (id) => set({ agentDetailId: id }),
  setDesignProjectId: (id) => set({ designProjectId: id }),
  clearPendingSplit: () => set({ pendingSplit: null }),
  navigateToAgent: (id) => {
    set({ agentDetailId: id, activePanel: "agent-detail" });
    const { openPanels } = get();
    if (!openPanels.includes("agent-detail")) {
      set({ openPanels: [...openPanels, "agent-detail"] });
    }
    syncURL(`/agents/${id}`);
  },
  backToAgents: () => {
    set({ activePanel: "agents", agentDetailId: null });
    const { openPanels } = get();
    if (!openPanels.includes("agents")) {
      set({ openPanels: [...openPanels, "agents"] });
    }
    syncURL("/agents");
  },
  navigateToDesignProject: (id, workspaceId) => {
    set({ designProjectId: id, activePanel: "design-project" });
    const { openPanels } = get();
    if (!openPanels.includes("design-project")) {
      set({ openPanels: [...openPanels, "design-project"] });
    }
    const ws = workspaceId || new URLSearchParams(window.location.search).get("workspaceId") || "default";
    syncURL(`/design/projects/${id}?workspaceId=${ws}`);
  },
  backToDesign: () => {
    set({ activePanel: "design", designProjectId: null });
    const { openPanels } = get();
    if (!openPanels.includes("design")) {
      set({ openPanels: [...openPanels, "design"] });
    }
    syncURL("/design");
  },
  initFromURL: () => {
    const parsed = parseURL();
    if (!parsed) {
      syncURL("/chat");
      return;
    }
    const { openPanels } = get();
    const updates: Partial<DockviewStore> = { activePanel: parsed.panel };
    if (parsed.designProjectId) updates.designProjectId = parsed.designProjectId;
    if (parsed.agentDetailId) updates.agentDetailId = parsed.agentDetailId;
    if (!openPanels.includes(parsed.panel)) {
      updates.openPanels = [...openPanels, parsed.panel];
    }
    set(updates as DockviewStore);
  },
  restoreFromURL: (panel, detail) => {
    const { openPanels } = get();
    const updates: Partial<DockviewStore> = {
      activePanel: panel,
      // Clear detail IDs when navigating to a non-detail panel
      designProjectId: detail?.designProjectId ?? null,
      agentDetailId: detail?.agentDetailId ?? null,
    };
    if (!openPanels.includes(panel)) {
      updates.openPanels = [...openPanels, panel];
    }
    set(updates as DockviewStore);
  },
}));
