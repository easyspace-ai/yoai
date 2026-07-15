import { create } from "zustand";

export type NavModule = "knowledge" | "feed" | "workflow" | "writing" | "agents" | "chat";

interface SidebarState {
  collapsed: boolean;
  activeModule: NavModule;
  toggle: () => void;
  setCollapsed: (collapsed: boolean) => void;
  setActiveModule: (module: NavModule) => void;
}

export const useSidebarStore = create<SidebarState>((set) => ({
  collapsed: false,
  activeModule: "chat",
  toggle: () => set((s) => ({ collapsed: !s.collapsed })),
  setCollapsed: (collapsed) => set({ collapsed }),
  setActiveModule: (activeModule) => set({ activeModule }),
}));
