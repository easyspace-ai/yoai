"use client";

import { Badge } from "@workbench/ui/badge";
import {
  IconWorld,
  IconLayout,
  IconDeviceDesktop,
  IconFileText,
  IconEye,
  IconTrash,
  IconDots,
} from "@tabler/icons-react";
import { Button } from "@workbench/ui/button";
import type { DesignProject } from "@/lib/design/design-api";

const TEMPLATE_ICONS: Record<string, React.ElementType> = {
  blank: IconFileText,
  website: IconWorld,
  landing: IconLayout,
  admin: IconDeviceDesktop,
  dashboard: IconLayout,
};

const STATUS_COLORS: Record<string, string> = {
  creating: "bg-amber-500/10 text-amber-500 border-amber-500/20",
  running: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
  idle: "bg-slate-500/10 text-slate-500 border-slate-500/20",
  stopped: "bg-red-500/10 text-red-500 border-red-500/20",
};

type DesignProjectCardProps = {
  project: DesignProject;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
};

export function DesignProjectCard({ project, onOpen, onDelete }: DesignProjectCardProps) {
  const Icon = TEMPLATE_ICONS[project.template] || IconWorld;
  const statusColor = STATUS_COLORS[project.status] || STATUS_COLORS.idle;
  const updatedAt = project.updated_at
    ? new Date(project.updated_at).toLocaleDateString()
    : null;

  return (
    <div className="group border border-border rounded-lg p-4 hover:border-primary/30 transition-all hover:shadow-sm bg-card">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center">
            <Icon className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold leading-tight truncate max-w-[160px]">
              {project.name}
            </h3>
            <Badge
              variant="outline"
              className={`text-[10px] h-4 px-1.5 mt-0.5 ${statusColor}`}
            >
              {project.status}
            </Badge>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 mb-3">
        {project.template && (
          <Badge variant="outline" className="text-[10px] font-normal h-4 px-1.5">
            {project.template}
          </Badge>
        )}
        {project.kind && (
          <Badge variant="outline" className="text-[10px] font-normal h-4 px-1.5">
            {project.kind}
          </Badge>
        )}
        {updatedAt && (
          <span className="text-[10px] text-muted-foreground ml-auto">
            {updatedAt}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 pt-2 border-t border-border">
        <Button
          variant="ghost"
          size="sm"
          className="h-6 text-[11px] gap-1"
          onClick={() => onOpen(project.id)}
        >
          <IconEye className="h-3 w-3" />
          Open
        </Button>
        <div className="flex-1" />
        <Button
          variant="ghost"
          size="sm"
          className="h-6 text-[11px] gap-1 text-red-500 hover:text-red-600 hover:bg-red-50"
          onClick={() => onDelete(project.id)}
        >
          <IconTrash className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
}
