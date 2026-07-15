"use client";

import { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
  IconChevronDown,
  IconChevronRight,
  IconFile,
  IconFolder,
  IconFolderOpen,
  IconLoader,
  IconLoader2,
  IconRefresh,
  IconDeviceFloppy,
  IconFileText,
} from "@tabler/icons-react";
import { Button } from "@workbench/ui/button";
import { cn } from "@workbench/ui/utils";
import {
  expandDesignAncestors,
  getDesignVisibleRows,
  type FileTreeNode,
} from "@/lib/design/design-file-tree";
import { useDesignProjectAdapter } from "@/hooks/design/use-design-project-adapter";

type VisibleRow = {
  path: string;
  depth: number;
  isDir: boolean;
  isExpanded: boolean;
  node: FileTreeNode;
};

function FileTreeChevron({ isDir, isExpanded }: { isDir: boolean; isExpanded: boolean }) {
  if (!isDir) return <span className="inline-block h-3.5 w-3.5 shrink-0" />;
  if (isExpanded) return <IconChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />;
  return <IconChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />;
}

function FileTreeNodeIcon({
  isDir,
  isExpanded,
}: {
  isDir: boolean;
  isExpanded: boolean;
}) {
  if (isDir) {
    if (isExpanded) return <IconFolderOpen className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />;
    return <IconFolder className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />;
  }
  return <IconFile className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />;
}

function FileTreeRow({
  row,
  activeFilePath,
  onToggleExpand,
  onOpenFile,
}: {
  row: VisibleRow;
  activeFilePath: string | null;
  onToggleExpand: (path: string) => void;
  onOpenFile: (path: string) => void;
}) {
  const isActive = activeFilePath === row.path;
  const paddingLeft = `${row.depth * 12 + 8}px`;

  return (
    <button
      type="button"
      className={cn(
        "flex w-full cursor-pointer items-center gap-1 py-0.5 pr-2 text-left text-sm hover:bg-muted/60",
        isActive && "bg-muted",
      )}
      style={{ paddingLeft }}
      onClick={() => {
        if (row.isDir) onToggleExpand(row.path);
        else onOpenFile(row.path);
      }}
    >
      <FileTreeChevron isDir={row.isDir} isExpanded={row.isExpanded} />
      <FileTreeNodeIcon isDir={row.isDir} isExpanded={row.isExpanded} />
      <span className="truncate text-xs">{row.node.name}</span>
    </button>
  );
}

function DesignFileTree({
  activeFilePath,
  onOpenFile,
}: {
  activeFilePath: string | null;
  onOpenFile: (path: string) => void;
}) {
  const { fileTree, filesLoading, filesError, refreshFiles, project } =
    useDesignProjectAdapter();
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!activeFilePath) return;
    setExpandedPaths((prev) => expandDesignAncestors(activeFilePath, prev));
  }, [activeFilePath]);

  const visibleRows = useMemo(
    () => (fileTree ? getDesignVisibleRows(fileTree, expandedPaths) : []),
    [fileTree, expandedPaths],
  );

  const toggleExpand = useCallback((path: string) => {
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  if (filesLoading) {
    return (
      <div className="flex items-center gap-2 p-3 text-xs text-muted-foreground">
        <IconLoader className="h-3.5 w-3.5 animate-spin" />
        Loading files…
      </div>
    );
  }

  if (filesError) {
    return (
      <div className="p-3 text-xs text-destructive">
        {filesError}
        <button
          type="button"
          className="ml-2 cursor-pointer underline"
          onClick={() => {
            void refreshFiles();
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  if (!fileTree || visibleRows.length === 0) {
    return <p className="p-3 text-xs text-muted-foreground">No files yet.</p>;
  }

  return (
    <div>
      <div className="flex items-center justify-between h-8 px-2 border-b border-border">
        <span className="truncate text-[11px] font-medium text-muted-foreground">
          {project?.name ?? "Files"}
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="h-6 w-6 p-0"
          title="Refresh files"
          onClick={() => {
            void refreshFiles();
          }}
        >
          <IconRefresh className="h-3 w-3" />
        </Button>
      </div>
      {visibleRows.map((row) => (
        <FileTreeRow
          key={row.path}
          row={row}
          activeFilePath={activeFilePath}
          onToggleExpand={toggleExpand}
          onOpenFile={onOpenFile}
        />
      ))}
    </div>
  );
}

function DesignFileEditor() {
  const { openFile, updateFileContent, saveActiveFile } = useDesignProjectAdapter();
  const [editingContent, setEditingContent] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (openFile) setEditingContent(openFile.content);
  }, [openFile]);

  const handleChange = useCallback(
    (value: string) => {
      setEditingContent(value);
      updateFileContent(value);
    },
    [updateFileContent],
  );

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      await saveActiveFile();
    } finally {
      setSaving(false);
    }
  }, [saveActiveFile]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        void handleSave();
      }
    },
    [handleSave],
  );

  if (!openFile) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
        Select a file to edit
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col min-h-0">
      <div className="flex items-center justify-between h-8 px-3 border-b border-border shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <IconFileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          <span className="text-[11px] text-muted-foreground truncate">
            {openFile.path}
          </span>
          {openFile.isDirty && (
            <span className="text-[10px] text-amber-500 shrink-0">(unsaved)</span>
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-6 gap-1 text-[10px]"
          onClick={handleSave}
          disabled={saving || openFile.isSaving}
        >
          {saving || openFile.isSaving ? (
            <IconLoader2 className="h-3 w-3 animate-spin" />
          ) : (
            <IconDeviceFloppy className="h-3 w-3" />
          )}
          Save
        </Button>
      </div>
      <textarea
        className="flex-1 min-h-0 resize-none bg-transparent p-3 text-sm font-mono outline-none border-0 focus:ring-0"
        value={editingContent}
        onChange={(e) => handleChange(e.target.value)}
        onKeyDown={handleKeyDown}
        spellCheck={false}
      />
    </div>
  );
}

/** Design workspace files panel — tree + editor. */
export const DesignFilesPanel = memo(function DesignFilesPanel() {
  const { activeFilePath, openFileByPath } = useDesignProjectAdapter();

  return (
    <div className="flex h-full min-h-0">
      {/* File tree sidebar */}
      <div className="w-52 border-r border-border shrink-0 overflow-y-auto bg-muted/20">
        <DesignFileTree activeFilePath={activeFilePath} onOpenFile={openFileByPath} />
      </div>
      {/* Editor area */}
      <div className="flex-1 min-w-0 min-h-0">
        <DesignFileEditor />
      </div>
    </div>
  );
});
