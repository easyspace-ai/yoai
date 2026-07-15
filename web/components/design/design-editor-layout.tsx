"use client";

import { type ReactNode, useState } from "react";
import { DesignProjectAdapterProvider } from "@/hooks/design/use-design-project-adapter";
import { DesignEditorTopbar } from "@/components/design/design-editor-topbar";
import { DesignSimplePane } from "@/components/design/design-simple-pane";
import { DesignAdvancedMode } from "@/components/design/design-advanced-mode";
import type { DesignProject } from "@/lib/design/design-api";

type DesignEditorLayoutProps = {
  projectId: string;
  workspaceId: string;
  project: DesignProject | null;
  onProjectRefresh?: () => void;
  onBack?: () => void;
};

export function DesignEditorLayout({
  projectId,
  workspaceId,
  project,
  onProjectRefresh,
  onBack,
}: DesignEditorLayoutProps) {
  const [advanced, setAdvanced] = useState(false);

  if (!workspaceId) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">
        No design workspace selected.
      </div>
    );
  }

  return (
    <DesignProjectAdapterProvider
      projectId={projectId}
      workspaceId={workspaceId}
      project={project}
      onProjectRefresh={onProjectRefresh}
    >
      <div className="flex flex-col flex-1 min-h-0">
        <DesignEditorTopbar
          project={project}
          workspaceId={workspaceId}
          advanced={advanced}
          onToggleAdvanced={advanced ? () => setAdvanced(false) : () => setAdvanced(true)}
          onBack={onBack}
        />
        <div className="min-h-0 flex-1 relative">
          {advanced ? (
            <DesignAdvancedMode
              project={project}
              workspaceId={workspaceId}
            />
          ) : (
            <DesignSimplePane
              project={project}
              workspaceId={workspaceId}
              advanced={advanced}
            />
          )}
        </div>
      </div>
    </DesignProjectAdapterProvider>
  );
}
