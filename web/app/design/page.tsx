"use client";

import { useEffect, useCallback } from "react";
import { Button } from "@workbench/ui/button";
import { Spinner } from "@workbench/ui/spinner";
import { Badge } from "@workbench/ui/badge";
import {
  IconPalette,
  IconPlus,
} from "@tabler/icons-react";
import { useDesignStore } from "@/stores/design-store";
import { useDockviewStore } from "@/lib/layout/dockview-store";
import { DesignCreateProjectForm } from "@/components/design/design-create-project-form";
import { DesignProjectCard } from "@/components/design/design-project-card";

const DEFAULT_WORKSPACE_ID = "default";

export default function DesignPage() {
  const {
    projects,
    projectsLoading,
    loadProjects,
    deleteProject,
  } = useDesignStore();

  useEffect(() => {
    loadProjects(DEFAULT_WORKSPACE_ID);
  }, [loadProjects]);

  const reloadProjects = useCallback(() => {
    loadProjects(DEFAULT_WORKSPACE_ID);
  }, [loadProjects]);

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this design project?")) return;
    await deleteProject(id, DEFAULT_WORKSPACE_ID);
  };

  const handleOpenProject = (id: string) => {
    const store = useDockviewStore.getState();
    store.navigateToDesignProject(id, DEFAULT_WORKSPACE_ID);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between h-10 px-4 border-b border-border shrink-0">
        <div className="flex items-center gap-2">
          <IconPalette className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-semibold">Design</span>
          <Badge variant="secondary" className="text-[10px] h-4 px-1.5">
            {projects?.length ?? 0}
          </Badge>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4">
        {/* Create form */}
        <div className="mb-6">
          <DesignCreateProjectForm
            workspaceId={DEFAULT_WORKSPACE_ID}
            onCreated={reloadProjects}
          />
        </div>

        {/* Projects list */}
        {projectsLoading ? (
          <div className="flex items-center justify-center h-32">
            <Spinner className="h-5 w-5" />
          </div>
        ) : (projects?.length ?? 0) === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-muted-foreground gap-2">
            <IconPalette className="h-10 w-10 opacity-30" />
            <p className="text-sm">No design projects yet</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {(projects ?? []).map((project) => (
              <DesignProjectCard
                key={project.id}
                project={project}
                onOpen={handleOpenProject}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
