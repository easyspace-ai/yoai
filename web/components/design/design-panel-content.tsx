"use client";

import type { IDockviewPanelProps } from "dockview-react";
import { DesignFilesPanel } from "@/components/design/design-files-panel";
import { DesignBrowserPanel } from "@/components/design/design-browser-panel";
import { DesignChangesPanel } from "@/components/design/design-changes-panel";
import { DesignDataPanel } from "@/components/design/design-data-panel";
import { DesignVisualEditWorkspace } from "@/components/design/visual-edit/design-visual-edit-workspace";
import { IconMessage } from "@tabler/icons-react";

type PanelType = "chat" | "files" | "changes" | "browser" | "data" | "visual-edit";

/** Renders the correct content component based on dockview panel params. */
export function DesignPanelContent(props: IDockviewPanelProps) {
  const panelType = (props.params?.panelType as PanelType) || "files";

  switch (panelType) {
    case "chat":
      return (
        <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
          <div className="flex flex-col items-center gap-2 text-center p-6">
            <IconMessage className="h-8 w-8 opacity-30" />
            <p className="text-xs max-w-xs">
              Chat session will connect to design agent once the session system
              is integrated.
            </p>
          </div>
        </div>
      );
    case "files":
      return <DesignFilesPanel />;
    case "changes":
      return <DesignChangesPanel />;
    case "browser":
      return <DesignBrowserPanel />;
    case "data":
      return <DesignDataPanel />;
    case "visual-edit":
      return <DesignVisualEditWorkspace />;
    default:
      return (
        <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
          Unknown panel: {panelType}
        </div>
      );
  }
}
