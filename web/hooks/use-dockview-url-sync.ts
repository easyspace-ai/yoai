"use client";

import { useEffect } from "react";
import { useDockviewStore } from "@/lib/layout/dockview-store";

/**
 * Parse the current URL path and return the matching panel id + detail info.
 * Duplicated from dockview-store.ts to avoid circular imports.
 */
function parseURLPath(): {
  panel: string;
  designProjectId?: string;
  agentDetailId?: string;
} | null {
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
    const validPanels = [
      "chat",
      "knowledge",
      "feed",
      "workflow",
      "writing",
      "agents",
      "design",
      "settings",
    ];
    if (validPanels.includes(panelMatch[1])) {
      return { panel: panelMatch[1] };
    }
  }

  return null;
}

/**
 * Bidirectional sync between DockviewStore and browser URL.
 *
 * - On mount: reads the URL and initializes the store (initFromURL).
 * - On popstate (back/forward): reads the URL and restores the store.
 *
 * Call this hook once in the root layout component.
 */
export function useDockviewURLSync() {
  // On mount, initialize store from URL
  useEffect(() => {
    const store = useDockviewStore.getState();
    store.initFromURL();
  }, []);

  // Listen for popstate (browser back/forward)
  useEffect(() => {
    const handlePopState = () => {
      const parsed = parseURLPath();
      if (!parsed) return;
      const store = useDockviewStore.getState();
      store.restoreFromURL(parsed.panel as ReturnType<typeof useDockviewStore.getState>["activePanel"], {
        designProjectId: parsed.designProjectId,
        agentDetailId: parsed.agentDetailId,
      });
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);
}
