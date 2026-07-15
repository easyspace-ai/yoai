"use client";

import { useState } from "react";
import { Button } from "@workbench/ui/button";
import { Input } from "@workbench/ui/input";
import { useKnowledgeStore } from "@/stores/knowledge-store";
import { IconFolderOpen, IconX, IconChevronRight } from "@tabler/icons-react";

export function WorkspacePicker() {
  const { workspacePath, workspaceName, workspaceOpen, openWorkspace, closeWorkspace } =
    useKnowledgeStore();
  const [showInput, setShowInput] = useState(false);
  const [inputPath, setInputPath] = useState("");

  const handleOpen = () => {
    if (!inputPath.trim()) return;
    openWorkspace(inputPath.trim());
    setShowInput(false);
    setInputPath("");
  };

  if (workspaceOpen && workspacePath) {
    return (
      <div className="flex items-center gap-2 h-8 px-2 border-b border-border shrink-0">
        <IconFolderOpen className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
        <span className="text-xs text-muted-foreground truncate flex-1 min-w-0">
          {workspaceName}
        </span>
        <span className="text-[10px] text-muted-foreground/50 shrink-0">
          {workspacePath.split("/").slice(0, -1).join("/")}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-5 w-5"
          onClick={closeWorkspace}
          title="Close workspace"
        >
          <IconX className="h-3 w-3" />
        </Button>
      </div>
    );
  }

  if (showInput) {
    return (
      <div className="flex items-center gap-1 px-2 py-1.5 border-b border-border shrink-0">
        <Input
          className="h-7 text-xs flex-1"
          placeholder="/path/to/project"
          value={inputPath}
          onChange={(e) => setInputPath(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleOpen();
            if (e.key === "Escape") {
              setShowInput(false);
              setInputPath("");
            }
          }}
          autoFocus
        />
        <Button size="sm" className="h-7 text-xs" onClick={handleOpen}>
          <IconChevronRight className="h-3 w-3" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-5 w-5"
          onClick={() => {
            setShowInput(false);
            setInputPath("");
          }}
        >
          <IconX className="h-3 w-3" />
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center py-8 px-4 border-b border-border shrink-0">
      <div className="flex flex-col items-center gap-2 text-center">
        <IconFolderOpen className="h-8 w-8 text-muted-foreground/40" />
        <p className="text-xs text-muted-foreground">Open a local project folder</p>
        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs"
          onClick={() => setShowInput(true)}
        >
          Open Folder
        </Button>
        <p className="text-[10px] text-muted-foreground/50 mt-1">
          Enter an absolute path like /Users/username/projects
        </p>
      </div>
    </div>
  );
}
