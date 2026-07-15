"use client";

import { useKnowledgeStore } from "@/stores/knowledge-store";
import { IconArrowLeftRight, IconX, IconFileText } from "@tabler/icons-react";
import { Button } from "@workbench/ui/button";

interface BacklinksProps {
  onClose: () => void;
}

interface BacklinkItem {
  path: string;
  title: string;
}

export function Backlinks({ onClose }: BacklinksProps) {
  const selectFile = useKnowledgeStore((s) => s.selectFile);

  // Backlinks are not yet implemented in the store; show placeholder
  const backlinks: BacklinkItem[] = [];

  return (
    <div className="flex flex-col h-full min-h-0 border-l border-border bg-background">
      {/* Header */}
      <div className="flex items-center justify-between h-8 px-2 border-b border-border shrink-0">
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
          <IconArrowLeftRight className="h-3 w-3" />
          Backlinks
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-5 w-5"
          onClick={onClose}
        >
          <IconX className="h-3 w-3" />
        </Button>
      </div>

      {/* Links list */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {backlinks.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full px-4 text-center">
            <IconArrowLeftRight className="h-8 w-8 text-muted-foreground/40 mb-2" />
            <p className="text-xs text-muted-foreground">No backlinks</p>
            <p className="text-[11px] text-muted-foreground/60 mt-1">
              Links to this note will appear here.
            </p>
          </div>
        ) : (
          backlinks.map((link) => (
            <button
              key={link.path}
              className="flex items-center gap-2 w-full px-3 py-2 text-left hover:bg-accent transition-colors border-b border-border/50 last:border-0"
              onClick={() => selectFile(link.path)}
            >
              <IconFileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium truncate">{link.title}</p>
                <p className="text-[10px] text-muted-foreground truncate">
                  {link.path}
                </p>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
