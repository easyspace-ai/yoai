"use client";

import type { IDockviewPanelProps } from "dockview-react";
import { KbFilesPanel } from "@/components/kb/kb-files-panel";
import { KbEditorPanel } from "@/components/kb/kb-editor-panel";
import { KbGraphPanel } from "@/components/kb/kb-graph-panel";
import { KbBacklinksPanel } from "@/components/kb/kb-backlinks-panel";

type PanelType = "files" | "editor" | "graph" | "backlinks";

/** Renders the correct content component based on dockview panel params. */
export function KbPanelContent(props: IDockviewPanelProps) {
  const panelType = (props.params?.panelType as PanelType) || "editor";

  switch (panelType) {
    case "files":
      return <KbFilesPanel />;
    case "editor":
      return <KbEditorPanel />;
    case "graph":
      return <KbGraphPanel />;
    case "backlinks":
      return <KbBacklinksPanel />;
    default:
      return (
        <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
          Unknown panel: {panelType}
        </div>
      );
  }
}
