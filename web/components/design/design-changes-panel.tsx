"use client";

import { memo } from "react";
import { IconGitBranch } from "@tabler/icons-react";
import { useDesignProjectAdapter } from "@/hooks/design/use-design-project-adapter";

/** Design workspace changes panel — placeholder until git diff is integrated. */
export const DesignChangesPanel = memo(function DesignChangesPanel() {
  const { project } = useDesignProjectAdapter();

  return (
    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
      <div className="flex flex-col items-center gap-2 text-center p-6">
        <IconGitBranch className="h-8 w-8 opacity-30" />
        <p className="text-sm font-medium text-foreground">Changes</p>
        <p className="text-xs max-w-xs">
          {project?.task_id
            ? "Git diff tracking will be available when the session system is integrated."
            : "Bind a task to track file diffs."}
        </p>
      </div>
    </div>
  );
});
