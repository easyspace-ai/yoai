"use client";

import { DesignFilesPanel } from "@/components/design/design-files-panel";
import { DesignBrowserPanel } from "@/components/design/design-browser-panel";
import { DesignChangesPanel } from "@/components/design/design-changes-panel";
import { DesignDataPanel } from "@/components/design/design-data-panel";
import { DesignPPTPanelStub } from "@/components/design/design-ppt-panel-stub";
import type { DesignCorePanelId } from "@/lib/design/design-panel-registry";

const COMPONENT_ALIASES: Record<string, string> = {
  "diff-files": "changes",
  "all-files": "files",
};

function resolveComponent(component: string): string {
  return COMPONENT_ALIASES[component] ?? component;
}

/** Design panel renderer — routes panel id to the correct design adapter. */
export function renderDesignPanel(panelId: string, component: string) {
  const resolved = resolveComponent(component);
  if (resolved === "files") return <DesignFilesPanel />;
  if (resolved === "changes") return <DesignChangesPanel />;
  if (resolved === "browser") return <DesignBrowserPanel />;
  if (resolved === "data") return <DesignDataPanel />;
  if (resolved === "slides") return <DesignPPTPanelStub panelLabel="Slides" />;
  if (resolved === "ppt") return <DesignPPTPanelStub panelLabel="PPT" />;
  // Fallback — show a placeholder for unknown panels
  return (
    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
      Unknown panel: {component}
    </div>
  );
}
