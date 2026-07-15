"use client";

import { useEffect } from "react";
import { Spinner } from "@workbench/ui/spinner";
import { useDesignStore } from "@/stores/design-store";
import { useDockviewStore } from "@/lib/layout/dockview-store";
import { DesignEditorLayout } from "@/components/design/design-editor-layout";

const DEFAULT_WORKSPACE_ID = "default";

/**
 * Fullscreen design project editor page.
 *
 * Rendered when the user navigates to /design/projects/:id.
 * Uses its own DockviewReact instance (via DesignDockviewLayout)
 * independent of the outer WorkbenchDockviewLayout.
 */
export default function DesignProjectPage() {
  const designProjectId = useDockviewStore((s) => s.designProjectId);
  const backToDesign = useDockviewStore((s) => s.backToDesign);

  const { currentProject, currentProjectLoading, loadProject, clearCurrentProject } =
    useDesignStore();

  // Also try to get the project ID from the URL if not in store
  const projectId = designProjectId || extractProjectIdFromURL();

  useEffect(() => {
    if (!projectId) return;
    const wsId = currentProject?.workspace_id || DEFAULT_WORKSPACE_ID;
    loadProject(projectId, wsId);
    return () => {
      clearCurrentProject();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const handleBack = () => {
    backToDesign();
    clearCurrentProject();
  };

  if (!projectId) {
    return (
      <div className="flex flex-1 items-center justify-center text-muted-foreground">
        <p className="text-sm">No project selected</p>
      </div>
    );
  }

  if (currentProjectLoading && !currentProject) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner className="h-5 w-5" />
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <DesignEditorLayout
        projectId={projectId}
        workspaceId={currentProject?.workspace_id || DEFAULT_WORKSPACE_ID}
        project={currentProject}
        onProjectRefresh={() =>
          loadProject(projectId, currentProject?.workspace_id || DEFAULT_WORKSPACE_ID)
        }
        onBack={handleBack}
      />
    </div>
  );
}

/** Extract project ID from the URL path: /design/projects/:id */
function extractProjectIdFromURL(): string | null {
  if (typeof window === "undefined") return null;
  const match = window.location.pathname.match(/^\/design\/projects\/([^/]+)$/);
  return match ? match[1] : null;
}
