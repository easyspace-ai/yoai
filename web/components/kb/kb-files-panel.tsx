"use client";

import { useCallback, useRef, useState } from "react";
import { cn } from "@workbench/ui/utils";
import { Button } from "@workbench/ui/button";
import { useKnowledgeStore } from "@/stores/knowledge-store";
import { WorkspacePicker } from "@/components/kb/workspace-picker";
import { FileTreeView, type FileTreeViewHandle } from "@/components/kb/file-tree-view";
import { SearchBar } from "@/components/kb/search-bar";
import { IconSearch, IconRefresh, IconPlus } from "@tabler/icons-react";

/**
 * Knowledge files panel — workspace picker + file tree + search overlay.
 *
 * Mirrors DesignFilesPanel pattern: this panel occupies one dockview group
 * and combines the workspace management and file browsing into a single view.
 */
export function KbFilesPanel() {
  const { loadTreeRoot, treeLoading } = useKnowledgeStore();
  const [showSearch, setShowSearch] = useState(false);
  const treeRef = useRef<FileTreeViewHandle>(null);

  const handleCreateFile = useCallback(() => {
    treeRef.current?.startCreate("");
  }, []);

  return (
    <div className="flex flex-col h-full min-h-0 relative">
      <WorkspacePicker />
      <div className="flex items-center justify-between h-7 px-2 border-b border-border shrink-0">
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
          Files
        </span>
        <div className="flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon"
            className="h-5 w-5"
            onClick={handleCreateFile}
            title="New file"
          >
            <IconPlus className="h-3 w-3" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-5 w-5"
            onClick={loadTreeRoot}
            title="Refresh"
          >
            <IconRefresh className={cn("h-3 w-3", treeLoading && "animate-spin")} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-5 w-5"
            onClick={() => setShowSearch(true)}
            title="Search files"
          >
            <IconSearch className="h-3 w-3" />
          </Button>
        </div>
      </div>
      {showSearch && <SearchBar onClose={() => setShowSearch(false)} />}
      <div className="flex-1 min-h-0 overflow-hidden">
        <FileTreeView ref={treeRef} />
      </div>
    </div>
  );
}
