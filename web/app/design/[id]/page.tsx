"use client";

import { useEffect } from "react";
import { Spinner } from "@workbench/ui/spinner";
import { useDesignStore } from "@/stores/design-store";
import { useDockviewStore } from "@/lib/layout/dockview-store";
import { DesignEditorLayout } from "@/components/design/design-editor-layout";
import type { PanelProps } from "@/lib/layout/panel-registry";

const DEFAULT_WORKSPACE_ID = "default";

export default function DesignProjectPage({ params, designProjectId }: PanelProps) {
  const projectId = designProjectId || params?.id;

  const { currentProject, currentProjectLoading, loadProject, clearCurrentProject } =
    useDesignStore();

  // Load project on mount
  useEffect(() => {
    if (!projectId) return;
    const wsId = currentProject?.workspace_id || DEFAULT_WORKSPACE_ID;
    loadProject(projectId, wsId);
    return () => {
      clearCurrentProject();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  // Navigate back
  const handleBack = () => {
    useDockviewStore.getState().backToDesign();
    clearCurrentProject();
  };

  if (!projectId) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        <p className="text-sm">No project selected</p>
      </div>
    );
  }

  if (currentProjectLoading && !currentProject) {
    return (
      <div className="flex items-center justify-center h-full">
        <Spinner className="h-5 w-5" />
      </div>
    );
  }

  return (
    <DesignEditorLayout
      projectId={projectId}
      workspaceId={currentProject?.workspace_id || DEFAULT_WORKSPACE_ID}
      project={currentProject}
      onProjectRefresh={() => loadProject(projectId, currentProject?.workspace_id || DEFAULT_WORKSPACE_ID)}
      onBack={handleBack}
    />
  );
}
