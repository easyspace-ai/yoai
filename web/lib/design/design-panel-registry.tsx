"use client";

import type { ComponentType } from "react";

export type DesignCorePanelId = "files" | "changes" | "browser" | "visual-edit" | "data";
export type DesignPPTPanelId = "ppt" | "slides";
export type DesignPanelId = DesignCorePanelId | DesignPPTPanelId;

/** Phase 5 extension flag — wire to runtime features when PPT UI ships. */
export const DESIGN_PPT_PANELS_ENABLED = false;

export const DESIGN_PROJECT_KIND = {
  website: "website",
  ppt: "ppt",
} as const;

export type DesignProjectKind = (typeof DESIGN_PROJECT_KIND)[keyof typeof DESIGN_PROJECT_KIND];

/** Lazy-loaded panel references (resolved at registry init). */
const panelModules: Record<DesignPanelId, () => Promise<{ default: ComponentType }>> = {
  files: () =>
    import("@/components/design/design-files-panel").then((m) => ({
      default: m.DesignFilesPanel,
    })),
  changes: () =>
    import("@/components/design/design-changes-panel").then((m) => ({
      default: m.DesignChangesPanel,
    })),
  browser: () =>
    import("@/components/design/design-browser-panel").then((m) => ({
      default: m.DesignBrowserPanel,
    })),
  "visual-edit": () =>
    import("@/components/design/visual-edit/design-visual-edit-panel").then((m) => ({
      default: m.DesignVisualEditPanel as unknown as ComponentType,
    })),
  data: () =>
    import("@/components/design/design-data-panel").then((m) => ({
      default: m.DesignDataPanel as unknown as ComponentType,
    })),
  slides: () =>
    import("@/components/design/design-ppt-panel-stub").then((m) => ({
      default: () => <m.DesignPPTPanelStub panelLabel="Slides" />,
    })) as unknown as Promise<{ default: ComponentType }>,
  ppt: () =>
    import("@/components/design/design-ppt-panel-stub").then((m) => ({
      default: () => <m.DesignPPTPanelStub panelLabel="PPT" />,
    })) as unknown as Promise<{ default: ComponentType }>,
};

type DesignPanelDef = {
  id: DesignPanelId;
  label: string;
  getComponent: () => Promise<{ default: ComponentType }>;
  /** Reserved PPT tabs are hidden until DESIGN_PPT_PANELS_ENABLED and kind=ppt. */
  pptOnly?: boolean;
};

const CORE_TAB_ORDER: DesignCorePanelId[] = ["files", "changes", "browser", "visual-edit", "data"];

export const DESIGN_PANELS: Record<DesignPanelId, DesignPanelDef> = {
  files: { id: "files", label: "Files", getComponent: panelModules.files },
  changes: { id: "changes", label: "Changes", getComponent: panelModules.changes },
  browser: { id: "browser", label: "Browser", getComponent: panelModules.browser },
  "visual-edit": { id: "visual-edit", label: "Design", getComponent: panelModules["visual-edit"] },
  data: { id: "data", label: "Data", getComponent: panelModules.data },
  slides: {
    id: "slides",
    label: "Slides",
    getComponent: panelModules.slides,
    pptOnly: true,
  },
  ppt: {
    id: "ppt",
    label: "PPT",
    getComponent: panelModules.ppt,
    pptOnly: true,
  },
};

/** Core tabs always shown in simple-mode editor. */
export const DESIGN_SIMPLE_TAB_ORDER: DesignCorePanelId[] = CORE_TAB_ORDER;

const PPT_TAB_ORDER: DesignPPTPanelId[] = ["slides", "ppt"];

export function designPptPanelsVisible(projectKind?: string): boolean {
  return DESIGN_PPT_PANELS_ENABLED && projectKind === DESIGN_PROJECT_KIND.ppt;
}

/** Tab order for Design simple-mode editor; PPT tabs appended when flag + kind allow. */
export function designSimpleTabOrder(projectKind?: string): DesignPanelId[] {
  if (!designPptPanelsVisible(projectKind)) {
    return [...CORE_TAB_ORDER];
  }
  return [...CORE_TAB_ORDER, ...PPT_TAB_ORDER];
}
