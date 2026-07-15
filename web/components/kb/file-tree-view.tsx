"use client";

import { useCallback, useEffect, useMemo, useRef, useState, forwardRef, useImperativeHandle } from "react";
import { cn } from "@workbench/ui/utils";
import { Button } from "@workbench/ui/button";
import { Input } from "@workbench/ui/input";
import { Spinner } from "@workbench/ui/spinner";
import { useKnowledgeStore, type FileTreeNode } from "@/stores/knowledge-store";
import { useTree, type VisibleRow } from "@/hooks/use-tree";
import { useMultiSelect } from "@/hooks/use-multi-select";
import { useTreeKeyboardNav } from "@/hooks/use-tree-keyboard-nav";
import {
  moveNodesInTree,
  computeMoveTargets,
  getVisiblePaths,
} from "@/lib/kb/file-tree-utils";
import {
  FileContextMenu,
  useFileRename,
  TreeNodeName,
} from "@/components/kb/kb-file-context-menu";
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

// ── File icons ────────────────────────────────────────────────────

const FILE_ICONS: Record<string, React.ElementType> = {
  ts: IconFileCode, tsx: IconFileCode, js: IconFileCode, jsx: IconFileCode,
  go: IconFileCode, py: IconFileCode, rs: IconFileCode, java: IconFileCode,
  md: IconFileText, txt: IconFileText, json: IconFileCode,
  png: IconPhoto, jpg: IconPhoto, jpeg: IconPhoto, gif: IconPhoto, svg: IconPhoto, webp: IconPhoto,
  css: IconFileCode, html: IconFileCode, yml: IconFileCode, yaml: IconFileCode,
};

function getFileIcon(name: string): React.ElementType {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  return FILE_ICONS[ext] || IconFile;
}

// ── TreeNode adapters for useTree ──────────────────────────────────

const getPath = (n: FileTreeNode) => n.path;
const getChildren = (n: FileTreeNode) => n.children;
const isDir = (n: FileTreeNode) => n.isDir;

// ── Drag & Drop Helpers ────────────────────────────────────────────

function isDropInvalid(sources: string[], targetPath: string): boolean {
  return sources.some((s) => s === targetPath || targetPath.startsWith(`${s}/`));
}

// ── TreeNodeItem ───────────────────────────────────────────────────

type TreeNodeItemProps = {
  row: VisibleRow<FileTreeNode>;
  tree: FileTreeNode[];
  setTree: React.Dispatch<React.SetStateAction<FileTreeNode[]>>;
  selectedFilePath: string | null;
  activeFolderPath: string;
  onToggleExpand: (path: string) => void;
  onOpenFile: (path: string) => void;
  onDeleteFile: (path: string) => void;
  onRenameFile: (oldPath: string, newPath: string) => Promise<void>;
  // Multi-select
  isSelectedFn: (path: string) => boolean;
  onSelect: (path: string, e: React.MouseEvent) => boolean;
  // Drag
  isDragging: boolean;
  dragOverPath: string | null;
  onDragStart: (path: string, e: React.DragEvent) => void;
  onDragEnd: () => void;
  onDragOver: (path: string, e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (targetPath: string, e: React.DragEvent) => void;
  selectedCount: number;
  selectedPaths: Set<string>;
};

function TreeNodeItem({
  row,
  tree,
  setTree,
  selectedFilePath,
  activeFolderPath,
  onToggleExpand,
  onOpenFile,
  onDeleteFile,
  onRenameFile,
  isSelectedFn,
  onSelect,
  isDragging,
  dragOverPath,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  selectedCount,
  selectedPaths,
}: TreeNodeItemProps) {
  const node = row.node;
  const isActive = !node.isDir && selectedFilePath === node.path;
  const isActiveFolder = node.isDir && activeFolderPath === node.path;
  const isSelected = isSelectedFn(node.path);
  const isDropTarget = node.isDir && dragOverPath === node.path;
  const rename = useFileRename(node, setTree, onRenameFile);

  const handleClick = (e: React.MouseEvent) => {
    if (e.button === 2) return;
    const consumed = onSelect(node.path, e);
    if (!consumed) {
      if (node.isDir) {
        onToggleExpand(node.path);
      } else {
        onOpenFile(node.path);
      }
    }
  };

  const rowClass = cn(
    "group flex w-full items-center gap-1 px-2 py-0.5 text-left text-sm cursor-pointer select-none",
    isSelected
      ? "bg-accent text-accent-foreground"
      : "hover:bg-muted",
    isActive && !isSelected && "bg-muted",
    isActiveFolder && !isSelected && "bg-muted/50",
    isDragging && isSelected && "opacity-50",
    isDropTarget && "bg-accent/40 ring-1 ring-accent",
  );

  const paddingLeft = `${row.depth * 12 + 8}px`;
  const Icon = node.isDir
    ? row.isExpanded
      ? IconFolderOpen
      : IconFolder
    : getFileIcon(node.name);

  const rowContent = (
    <div
      className={rowClass}
      style={{ paddingLeft }}
      onClick={handleClick}
      draggable={true}
      onDragStart={(e) => onDragStart(node.path, e)}
      onDragEnd={onDragEnd}
      onDragOver={(e) => {
        if (node.isDir) onDragOver(node.path, e);
      }}
      onDragLeave={onDragLeave}
      onDrop={(e) => {
        if (node.isDir) onDrop(node.path, e);
      }}
    >
      {/* Chevron for dirs */}
      {node.isDir ? (
        <IconChevronRight
          className={cn(
            "h-3 w-3 shrink-0 text-muted-foreground/60 transition-transform",
            row.isExpanded && "rotate-90",
          )}
        />
      ) : (
        <span className="w-3 shrink-0" />
      )}

      {/* File/folder icon */}
      <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />

      {/* Name */}
      <TreeNodeName node={node} isActive={isActive} rename={rename} />
    </div>
  );

  return (
    <FileContextMenu
      node={node}
      tree={tree}
      setTree={setTree}
      onDeleteFile={onDeleteFile}
      onRenameFile={onRenameFile}
      onStartRename={rename.handleStartRename}
      selectedCount={selectedCount}
      selectedPaths={selectedPaths}
    >
      {rowContent}
    </FileContextMenu>
  );
}

// ── FileTreeView (main component) ─────────────────────────────────

export type FileTreeViewHandle = {
  startCreate: (dirPath: string) => void;
};

export const FileTreeView = forwardRef<FileTreeViewHandle, {}>(function FileTreeView(
  _props: {},
  ref,
) {
  const {
    workspaceOpen,
    rootTree,
    treeLoading,
    selectedFilePath,
    loadTreeChildren,
    selectFile,
    createFile,
    deleteFile,
    renameFile,
  } = useKnowledgeStore();

  // Local tree state for optimistic updates
  const [localTree, setLocalTree] = useState<FileTreeNode[]>(rootTree);
  useEffect(() => {
    setLocalTree(rootTree);
  }, [rootTree]);

  // useTree hook
  const tree = useTree<FileTreeNode>({
    nodes: localTree,
    getPath,
    getChildren,
    isDir,
    chainCollapse: true,
  });
  const { visibleRows, toggle, expand, collapse, isExpanded } = tree;

  // Keyboard navigation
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
        const findNode = (nodes: FileTreeNode[]): FileTreeNode | null => {
          for (const n of nodes) {
            if (n.path === path) return n;
            const found = findNode(n.children);
            if (found) return found;
          }
          return null;
        };
        const node = findNode(localTree);
        if (node && node.isDir && !node.loaded) {
          loadTreeChildren(path);
        }
      }
    }
    prevExpanded.current = tree.expanded;
  }, [tree.expanded, localTree, loadTreeChildren]);

  // Visible paths for multi-select
  const visiblePaths = useMemo(
    () => getVisiblePaths(
      { name: "", path: "", isDir: true, children: localTree, loaded: true },
      tree.expanded,
    ),
    [localTree, tree.expanded],
  );

  // Multi-select
  const multiSelect = useMultiSelect({ items: visiblePaths });

  // ── Drag & Drop ──────────────────────────────────────────────────

  const [isDragging, setIsDragging] = useState(false);
  const [dragOverPath, setDragOverPath] = useState<string | null>(null);
  const dragPathsRef = useRef<string[]>([]);

  const handleDragStart = useCallback(
    (path: string, e: React.DragEvent) => {
      const paths = multiSelect.selectedPaths.has(path)
        ? [...multiSelect.selectedPaths]
        : [path];
      if (!multiSelect.selectedPaths.has(path)) multiSelect.setSelectedPaths(new Set([path]));
      dragPathsRef.current = paths;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", JSON.stringify(paths));
      setIsDragging(true);
    },
    [multiSelect],
  );

  const handleDragEnd = useCallback(() => {
    setIsDragging(false);
    setDragOverPath(null);
    dragPathsRef.current = [];
  }, []);

  // Safety net: clear drag state if dragend doesn't fire
  useEffect(() => {
    if (!isDragging) return;
    const cleanup = () => {
      setIsDragging(false);
      setDragOverPath(null);
      dragPathsRef.current = [];
    };
    document.addEventListener("dragend", cleanup);
    return () => document.removeEventListener("dragend", cleanup);
  }, [isDragging]);

  const handleDragOver = useCallback((targetPath: string, e: React.DragEvent) => {
    const sources = dragPathsRef.current;
    console.log("[KB Drag] handleDragOver", { targetPath, sources, isDropInvalid: isDropInvalid(sources, targetPath) });
    if (isDropInvalid(sources, targetPath)) return;
    const allSameParent = sources.every((s) => {
      const parent = s.includes("/") ? s.substring(0, s.lastIndexOf("/")) : "";
      return parent === targetPath;
    });
    console.log("[KB Drag] allSameParent:", allSameParent);
    if (allSameParent) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDragOverPath(targetPath);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    const related = e.relatedTarget as Node | null;
    if (related && (e.currentTarget as Node).contains(related)) return;
    setDragOverPath(null);
  }, []);

  const handleDrop = useCallback(
    (targetPath: string, e: React.DragEvent) => {
      e.preventDefault();
      setDragOverPath(null);
      setIsDragging(false);
      const sources = dragPathsRef.current;
      if (sources.length === 0 || isDropInvalid(sources, targetPath)) return;

      // Compute targets
      const root = { name: "", path: "", isDir: true, children: localTree, loaded: true };
      const targets = computeMoveTargets(root, sources, targetPath);

      // Optimistic update
      const updated = moveNodesInTree(root, sources, targetPath);
      setLocalTree(updated.children || []);
      multiSelect.setSelectedPaths(new Set());

      // Backend calls
      for (const { oldPath, newPath } of targets) {
        renameFile(oldPath, newPath);
      }
    },
    [localTree, renameFile, multiSelect],
  );

  // ── Inline File Creation ─────────────────────────────────────────

  const [creatingInDir, setCreatingInDir] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Expose startCreate to parent via ref
  useImperativeHandle(ref, () => ({
    startCreate: (dirPath: string) => {
      setCreatingInDir(dirPath);
      setNewName("");
    },
  }));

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

  // ── Active folder tracking ───────────────────────────────────────

  const [activeFolderPath, setActiveFolderPath] = useState("");

  const handleToggleExpand = useCallback(
    (path: string) => {
      setActiveFolderPath(path);
      toggle(path);
    },
    [toggle],
  );

  // Keyboard shortcuts: Escape to clear selection, Ctrl+A to select all
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        multiSelect.clearSelection();
      } else if ((e.ctrlKey || e.metaKey) && e.key === "a") {
        e.preventDefault();
        multiSelect.selectAll();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [multiSelect]);

  const handleRowClick = useCallback(
    (row: VisibleRow<FileTreeNode>) => {
      nav.setFocusedPath(row.path);
      if (row.isDir) {
        handleToggleExpand(row.path);
      } else {
        selectFile(row.path);
      }
    },
    [nav, handleToggleExpand, selectFile],
  );

  if (!workspaceOpen) return null;

  return (
    <div
      className="overflow-y-auto py-0.5 outline-none flex-1 min-h-0"
      tabIndex={0}
      role="tree"
      onKeyDown={nav.handleKeyDown}
    >
      {treeLoading && localTree.length === 0 && (
        <div className="flex items-center justify-center py-8">
          <Spinner className="h-4 w-4" />
        </div>
      )}

      {!treeLoading && localTree.length === 0 && (
        <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
          <IconFile className="h-6 w-6 text-muted-foreground/40 mb-1" />
          <p className="text-[11px] text-muted-foreground">Empty folder</p>
        </div>
      )}

      {/* Inline create at root */}
      {creatingInDir === "" && (
        <div className="flex items-center gap-1 px-2 py-1" style={{ paddingLeft: "12px" }}>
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

      {visibleRows.map((row) => (
        <div key={row.path}>
          <TreeNodeItem
            row={row}
            tree={localTree}
            setTree={setLocalTree}
            selectedFilePath={selectedFilePath}
            activeFolderPath={activeFolderPath}
            onToggleExpand={handleToggleExpand}
            onOpenFile={selectFile}
            onDeleteFile={deleteFile}
            onRenameFile={renameFile}
            isSelectedFn={multiSelect.isSelected}
            onSelect={multiSelect.handleClick}
            isDragging={isDragging}
            dragOverPath={dragOverPath}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            selectedCount={multiSelect.selectedPaths.size}
            selectedPaths={multiSelect.selectedPaths}
          />

          {/* Inline create input for directories */}
          {creatingInDir === row.path && row.isDir && row.isExpanded && (
            <div
              className="flex items-center gap-1 px-2 py-1"
              style={{ paddingLeft: `${(row.depth + 1) * 12 + 12}px` }}
            >
              <Input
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
      ))}
    </div>
  );
});
