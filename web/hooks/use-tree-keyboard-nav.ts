"use client";

import { useCallback, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { VisibleRow } from "./use-tree";

export interface UseTreeKeyboardNavOptions<N> {
  visibleRows: VisibleRow<N>[];
  toggle: (path: string) => void;
  expand: (path: string) => void;
  collapse: (path: string) => void;
  isExpanded: (path: string) => boolean;
  onActivate?: (row: VisibleRow<N>) => void;
}

export interface UseTreeKeyboardNavResult<N> {
  focusedPath: string | null;
  setFocusedPath: (path: string | null) => void;
  handleKeyDown: (e: ReactKeyboardEvent) => void;
  visibleRows: VisibleRow<N>[];
}

function moveIndex(idx: number, delta: number, max: number): number {
  if (idx < 0) return delta > 0 ? 0 : max - 1;
  return Math.max(0, Math.min(idx + delta, max - 1));
}

function findParentIndex<N>(rows: VisibleRow<N>[], idx: number): number {
  const row = rows[idx];
  for (let i = idx - 1; i >= 0; i--) {
    if (rows[i].depth < row.depth) return i;
  }
  return -1;
}

interface HorizontalCtx<N> {
  rows: VisibleRow<N>[];
  idx: number;
  isExpanded: (p: string) => boolean;
  expand: (p: string) => void;
  collapse: (p: string) => void;
  setFocusedPath: (p: string | null) => void;
}

function handleHorizontal<N>(key: "ArrowLeft" | "ArrowRight", ctx: HorizontalCtx<N>): boolean {
  const { rows, idx, isExpanded, expand, collapse, setFocusedPath } = ctx;
  const row = rows[idx];
  if (!row) return false;
  if (key === "ArrowRight") {
    if (row.isDir && !isExpanded(row.path)) expand(row.path);
    else if (idx + 1 < rows.length) setFocusedPath(rows[idx + 1].path);
    return true;
  }
  if (row.isDir && isExpanded(row.path)) {
    collapse(row.path);
    return true;
  }
  const parent = findParentIndex(rows, idx);
  if (parent >= 0) setFocusedPath(rows[parent].path);
  return true;
}

export function useTreeKeyboardNav<N>(
  opts: UseTreeKeyboardNavOptions<N>,
): UseTreeKeyboardNavResult<N> {
  const { visibleRows, toggle, expand, collapse, isExpanded, onActivate } = opts;
  const [focusedPath, setFocusedPath] = useState<string | null>(null);

  const handleKeyDown = useCallback(
    (e: ReactKeyboardEvent) => {
      const max = visibleRows.length;
      if (max === 0) return;
      const idx = visibleRows.findIndex((r) => r.path === focusedPath);

      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          setFocusedPath(visibleRows[moveIndex(idx, 1, max)].path);
          break;
        case "ArrowUp":
          e.preventDefault();
          setFocusedPath(visibleRows[moveIndex(idx, -1, max)].path);
          break;
        case "ArrowLeft":
        case "ArrowRight":
          e.preventDefault();
          handleHorizontal(e.key as "ArrowLeft" | "ArrowRight", { rows: visibleRows, idx, isExpanded, expand, collapse, setFocusedPath });
          break;
        case "Enter":
        case " ":
          e.preventDefault();
          {
            const row = visibleRows[idx];
            if (row) {
              if (row.isDir) toggle(row.path);
              else onActivate?.(row);
            }
          }
          break;
      }
    },
    [visibleRows, focusedPath, toggle, expand, collapse, isExpanded, onActivate],
  );

  return { focusedPath, setFocusedPath, handleKeyDown, visibleRows };
}
