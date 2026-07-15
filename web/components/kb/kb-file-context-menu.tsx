"use client";

import React, { useCallback, useRef, useState, useEffect } from "react";
import type { FileTreeNode } from "@/stores/knowledge-store";
import { renameNodeInTree } from "@/lib/kb/file-tree-utils";
import { useKnowledgeStore } from "@/stores/knowledge-store";

// ── Inline Rename Hook ────────────────────────────────────────────

export function useFileRename(
  node: FileTreeNode,
  setTree: React.Dispatch<React.SetStateAction<FileTreeNode[]>>,
  onRenameFile?: (oldPath: string, newPath: string) => Promise<void>,
) {
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(node.name);

  const handleStartRename = useCallback(() => {
    setRenameValue(node.name);
    setIsRenaming(true);
  }, [node.name]);

  const handleCancelRename = useCallback(() => {
    setIsRenaming(false);
  }, []);

  const handleSubmitRename = useCallback(
    (newName: string) => {
      if (!newName.trim() || newName === node.name) {
        setIsRenaming(false);
        return;
      }
      const parentPath =
        node.path.includes("/") ? node.path.substring(0, node.path.lastIndexOf("/")) : "";
      const newPath = parentPath ? `${parentPath}/${newName.trim()}` : newName.trim();

      // Optimistic tree update
      setTree((prev) => {
        const wrapper = { name: "", path: "", isDir: true, children: prev, loaded: true };
        const updated = renameNodeInTree(wrapper, node.path, newPath);
        return updated.children || [];
      });
      setIsRenaming(false);

      // Actual backend call
      onRenameFile?.(node.path, newPath);
    },
    [node.path, node.name, setTree, onRenameFile],
  );

  // Reset when node changes
  useEffect(() => {
    setRenameValue(node.name);
  }, [node.name]);

  return {
    isRenaming,
    renameValue,
    setRenameValue,
    handleStartRename,
    handleCancelRename,
    handleSubmitRename,
  };
}

// ── TreeNode Name ─────────────────────────────────────────────────

export function TreeNodeName({
  node,
  isActive,
  rename,
}: {
  node: FileTreeNode;
  isActive: boolean;
  rename: ReturnType<typeof useFileRename>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (rename.isRenaming && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [rename.isRenaming]);

  if (rename.isRenaming) {
    return (
      <input
        ref={inputRef}
        className="flex-1 min-w-0 bg-transparent text-xs outline-none border border-accent rounded px-1 py-0"
        value={rename.renameValue}
        onChange={(e) => rename.setRenameValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") rename.handleSubmitRename(rename.renameValue);
          if (e.key === "Escape") rename.handleCancelRename();
          e.stopPropagation();
        }}
        onBlur={() => rename.handleSubmitRename(rename.renameValue)}
        onClick={(e) => e.stopPropagation()}
      />
    );
  }

  return (
    <span
      className={`truncate flex-1 min-w-0 text-xs ${isActive ? "text-foreground font-medium" : "text-muted-foreground"}`}
    >
      {node.name}
    </span>
  );
}

// ── Simple Context Menu ───────────────────────────────────────────

type ContextMenuAction = {
  label: string;
  shortcut?: string;
  onClick: () => void;
  danger?: boolean;
};

function ContextMenuPopup({
  x,
  y,
  actions,
  onClose,
}: {
  x: number;
  y: number;
  actions: ContextMenuAction[];
  onClose: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const keyHandler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", keyHandler);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("keydown", keyHandler);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      className="fixed z-50 min-w-[140px] rounded-md border border-border bg-popover p-1 shadow-md"
      style={{ left: x, top: y }}
      role="menu"
    >
      {actions.map((action, i) => (
        <button
          key={i}
          className={`flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-xs ${
            action.danger
              ? "text-destructive hover:bg-destructive/10"
              : "text-popover-foreground hover:bg-accent hover:text-accent-foreground"
          }`}
          onClick={() => {
            action.onClick();
            onClose();
          }}
          role="menuitem"
        >
          <span className="flex-1 text-left">{action.label}</span>
          {action.shortcut && (
            <span className="text-[10px] text-muted-foreground/50">{action.shortcut}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export function FileContextMenu({
  node,
  tree,
  setTree,
  onDeleteFile,
  onRenameFile,
  onStartRename,
  selectedCount,
  selectedPaths,
  children,
}: {
  node: FileTreeNode;
  tree: FileTreeNode[];
  setTree: React.Dispatch<React.SetStateAction<FileTreeNode[]>>;
  onDeleteFile?: (path: string) => void;
  onRenameFile?: (oldPath: string, newPath: string) => Promise<void>;
  onStartRename: () => void;
  selectedCount?: number;
  selectedPaths?: Set<string>;
  children: React.ReactNode;
}) {
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const renameFile = useKnowledgeStore((s) => s.renameFile);

  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setContextMenu({ x: e.clientX, y: e.clientY });
    },
    [],
  );

  const handleDelete = useCallback(() => {
    const pathsToDelete =
      selectedCount && selectedCount > 1 && selectedPaths
        ? [...selectedPaths]
        : [node.path];
    for (const p of pathsToDelete) {
      onDeleteFile?.(p);
    }
  }, [node.path, onDeleteFile, selectedCount, selectedPaths]);

  const handleRename = useCallback(() => {
    onStartRename();
  }, [onStartRename]);

  const actions: ContextMenuAction[] = [
    { label: "Rename", onClick: handleRename },
    { label: "Delete", onClick: handleDelete, danger: true },
  ];

  return (
    <div onContextMenu={handleContextMenu}>
      {children}
      {contextMenu && (
        <ContextMenuPopup
          x={contextMenu.x}
          y={contextMenu.y}
          actions={actions}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
}
