"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@workbench/ui/utils";
import { Button } from "@workbench/ui/button";
import { Input } from "@workbench/ui/input";
import { Spinner } from "@workbench/ui/spinner";
import { useKnowledgeStore, type FileTreeNode } from "@/stores/knowledge-store";
import { useTree, type VisibleRow } from "@/hooks/use-tree";
import { useTreeKeyboardNav } from "@/hooks/use-tree-keyboard-nav";
import {
  IconChevronRight,
  IconFolder,
  IconFolderOpen,
  IconFileText,
  IconFileCode,
  IconPhoto,
  IconFile,
  IconPlus,
  IconTrash,
  IconRefresh,
} from "@tabler/icons-react";

// Icon mapping by extension
const FILE_ICONS: Record<string, React.ElementType> = {
  ts: IconFileCode, tsx: IconFileCode, js: IconFileCode, jsx: IconFileCode,
  go: IconFileCode, py: IconFileCode, rs: IconFileCode, java: IconFileCode,
  md: IconFileText, txt: IconFileText, json: IconFileCode,
  png: IconPhoto, jpg: IconPhoto, jpeg: IconPhoto, gif: IconPhoto, svg: IconPhoto, webp: IconPhoto,
  css: IconFileCode, html: IconFileCode, yml: IconFileCode, yaml: IconFileCode,
};

// Module-level adapters for useTree
const getPath = (n: FileTreeNode) => n.path;
const getChildren = (n: FileTreeNode) => n.children;
const isDir = (n: FileTreeNode) => n.isDir;

function getFileIcon(name: string): React.ElementType {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  return FILE_ICONS[ext] || IconFile;
}

export function FileTreeView() {
  const {
    workspaceOpen,
    rootTree,
    treeLoading,
    selectedFilePath,
    loadTreeChildren,
    selectFile,
    createFile,
    deleteFile,
  } = useKnowledgeStore();

  const tree = useTree<FileTreeNode>({
    nodes: rootTree,
    getPath,
    getChildren,
    isDir,
    chainCollapse: true,
  });
  const { visibleRows, toggle, expand, collapse, isExpanded } = tree;

  const nav = useTreeKeyboardNav<FileTreeNode>({
    visibleRows,
    toggle,
    expand,
    collapse,
    isExpanded,
    onActivate: (row) => {
      if (!row.isDir) selectFile(row.path);
    },
  });

  // Lazy-load children when expanding
  const prevExpanded = useRef(tree.expanded);
  useEffect(() => {
    for (const path of tree.expanded) {
      if (!prevExpanded.current.has(path)) {
        // Newly expanded — find the node and load children if not loaded
        const findNode = (nodes: FileTreeNode[]): FileTreeNode | null => {
          for (const n of nodes) {
            if (n.path === path) return n;
            const found = findNode(n.children);
            if (found) return found;
          }
          return null;
        };
        const node = findNode(rootTree);
        if (node && node.isDir && !node.loaded) {
          loadTreeChildren(path);
        }
      }
    }
    prevExpanded.current = tree.expanded;
  }, [tree.expanded, rootTree, loadTreeChildren]);

  // Inline file creation state
  const [creatingInDir, setCreatingInDir] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (creatingInDir !== null && inputRef.current) {
      inputRef.current.focus();
    }
  }, [creatingInDir]);

  const handleCreateConfirm = useCallback(() => {
    if (!newName.trim() || creatingInDir === null) return;
    createFile(creatingInDir, newName.trim());
    setNewName("");
    setCreatingInDir(null);
  }, [newName, creatingInDir, createFile]);

  const handleRowClick = useCallback((row: VisibleRow<FileTreeNode>) => {
    nav.setFocusedPath(row.path);
    if (row.isDir) {
      toggle(row.path);
    } else {
      selectFile(row.path);
    }
  }, [nav, toggle, selectFile]);

  if (!workspaceOpen) return null;

  return (
    <div
      className="overflow-y-auto py-0.5 outline-none flex-1 min-h-0"
      tabIndex={0}
      role="tree"
      onKeyDown={nav.handleKeyDown}
    >
      {treeLoading && rootTree.length === 0 && (
        <div className="flex items-center justify-center py-8">
          <Spinner className="h-4 w-4" />
        </div>
      )}

      {!treeLoading && rootTree.length === 0 && (
        <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
          <IconFile className="h-6 w-6 text-muted-foreground/40 mb-1" />
          <p className="text-[11px] text-muted-foreground">Empty folder</p>
        </div>
      )}

      {visibleRows.map((row) => {
        const isSelected = !row.isDir && selectedFilePath === row.path;
        const isFocused = nav.focusedPath === row.path;
        const Icon = row.isDir
          ? row.isExpanded
            ? IconFolderOpen
            : IconFolder
          : getFileIcon(row.displayName);

        return (
          <div key={row.path}>
            <div
              className={cn(
                "flex items-center gap-1 h-7 cursor-pointer text-xs select-none rounded-sm mx-1 px-1 group",
                isSelected
                  ? "bg-primary/10 text-primary"
                  : isFocused
                    ? "bg-accent text-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
              style={{ paddingLeft: `${row.depth * 14 + 4}px` }}
              onClick={() => handleRowClick(row)}
              onContextMenu={(e) => {
                e.preventDefault();
                nav.setFocusedPath(row.path);
              }}
            >
              {/* Chevron for dirs */}
              {row.isDir ? (
                <IconChevronRight
                  className={cn(
                    "h-3 w-3 shrink-0 transition-transform",
                    row.isExpanded && "rotate-90",
                  )}
                />
              ) : (
                <span className="w-3 shrink-0" />
              )}

              {/* Icon */}
              {row.isDir ? (
                <Icon className="h-3.5 w-3.5 shrink-0 text-amber-500/70" />
              ) : (
                <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              )}

              {/* Name */}
              <span className="truncate flex-1 min-w-0">{row.displayName}</span>

              {/* Action buttons (hover) */}
              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100">
                {row.isDir && (
                  <button
                    className="p-0.5 rounded hover:bg-accent-foreground/10"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!row.isExpanded) toggle(row.path);
                      setCreatingInDir(row.path);
                      setNewName("");
                    }}
                    title="New file"
                  >
                    <IconPlus className="h-3 w-3" />
                  </button>
                )}
                <button
                  className="p-0.5 rounded hover:bg-destructive/10 hover:text-destructive"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm(`Delete "${row.displayName}"?`)) {
                      deleteFile(row.path);
                    }
                  }}
                  title="Delete"
                >
                  <IconTrash className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* Inline new file input */}
            {creatingInDir === row.path && (
              <div
                className="flex items-center gap-1 px-2 py-1"
                style={{ paddingLeft: `${(row.depth + 1) * 14 + 12}px` }}
              >
                <Input
                  ref={inputRef}
                  className="h-6 text-xs"
                  placeholder="filename.md"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCreateConfirm();
                    if (e.key === "Escape") {
                      setNewName("");
                      setCreatingInDir(null);
                    }
                  }}
                  onBlur={() => {
                    setTimeout(() => {
                      setNewName("");
                      setCreatingInDir(null);
                    }, 200);
                  }}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
