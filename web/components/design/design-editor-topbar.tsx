"use client";

import { useCallback, useState } from "react";
import {
  IconArrowLeft,
  IconRefresh,
  IconExternalLink,
  IconPlayerPlay,
  IconPlayerStop,
  IconWorld,
} from "@tabler/icons-react";
import { Button } from "@workbench/ui/button";
import { Badge } from "@workbench/ui/badge";
import { useDesignProjectAdapter } from "@/hooks/design/use-design-project-adapter";
import type { DesignProject } from "@/lib/design/design-api";
import { cn } from "@workbench/ui/utils";

type DesignEditorTopbarProps = {
  project: DesignProject | null;
  workspaceId: string;
  advanced: boolean;
  onToggleAdvanced?: () => void;
  onBack?: () => void;
};

const STATUS_COLORS: Record<string, string> = {
  creating: "bg-amber-500/10 text-amber-500 border-amber-500/20",
  running: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
  idle: "bg-slate-500/10 text-slate-500 border-slate-500/20",
  stopped: "bg-red-500/10 text-red-500 border-red-500/20",
};

export function DesignEditorTopbar({
  project,
  workspaceId: _workspaceId,
  advanced: _advanced,
  onToggleAdvanced: _onToggleAdvanced,
  onBack,
}: DesignEditorTopbarProps) {
  const { restartPreview, preview, previewUrl } = useDesignProjectAdapter();
  const [restarting, setRestarting] = useState(false);

  const handleRestart = useCallback(async () => {
    setRestarting(true);
    try {
      await restartPreview();
    } finally {
      setRestarting(false);
    }
  }, [restartPreview]);

  const statusColor = project?.status
    ? STATUS_COLORS[project.status] || STATUS_COLORS.idle
    : "";

  return (
    <div className="flex items-center gap-2 h-10 px-3 border-b border-border shrink-0">
      {onBack && (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-7 p-0 shrink-0"
          onClick={onBack}
        >
          <IconArrowLeft className="h-4 w-4" />
        </Button>
      )}
      <IconWorld className="h-4 w-4 text-muted-foreground shrink-0" />
      <span className="text-sm font-semibold truncate">
        {project?.name ?? "Design Project"}
      </span>
      {project?.status && (
        <Badge
          variant="outline"
          className={cn("text-[10px] h-4 px-1.5 shrink-0", statusColor)}
        >
          {project.status}
        </Badge>
      )}
      {preview.message && (
        <span className="hidden sm:inline text-xs text-muted-foreground truncate">
          — {preview.message}
        </span>
      )}
      <span className="flex-1" />

      {/* Preview URL link */}
      {preview.ready && (
        <a
          href={previewUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 h-7 px-2 text-[11px] rounded-md border border-border hover:bg-muted shrink-0"
        >
          <IconExternalLink className="h-3 w-3" />
          Preview
        </a>
      )}

      {/* Restart / Start button */}
      {preview.ready ? (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1 text-xs shrink-0"
          disabled={restarting}
          onClick={handleRestart}
        >
          <IconRefresh className={cn("h-3.5 w-3.5", restarting && "animate-spin")} />
          {restarting ? "Restarting…" : "Restart"}
        </Button>
      ) : preview.loading ? (
        <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs shrink-0" disabled>
          <IconRefresh className="h-3.5 w-3.5 animate-spin" />
          Starting…
        </Button>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1 text-xs shrink-0"
          onClick={handleRestart}
        >
          <IconPlayerPlay className="h-3.5 w-3.5" />
          Start Preview
        </Button>
      )}
    </div>
  );
}
