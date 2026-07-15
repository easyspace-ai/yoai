"use client";

import { useCallback, useRef } from "react";
import { designDirectSave, designEnableSourceMapping } from "@/lib/design/design-api";
import type { PendingChange, SelectedElement, DirectSaveResult } from "@/lib/design/visual-edit/types";
import type { SourceMappingStatus } from "@/hooks/design/use-visual-edit-state";

function buildSavePayload(element: SelectedElement, text: string | null, changes: PendingChange[]) {
  const payload: Array<
    | { type: "text"; oldText: string; newText: string }
    | { type: "style"; property: string; value: string }
  > = [];
  if (text !== null) payload.push({ type: "text", oldText: element.textContent, newText: text });
  for (const change of changes)
    payload.push({ type: "style", property: change.property, value: change.value });
  return payload;
}

interface DirectSaveContext {
  projectId: string;
  workspaceId: string;
  pendingTextRef: React.MutableRefObject<string | null>;
  pendingChangesRef: React.MutableRefObject<PendingChange[]>;
  setSourceMappingError: (v: string | null) => void;
  setIsSaving: (v: boolean) => void;
  setPendingChanges: (v: PendingChange[] | ((prev: PendingChange[]) => PendingChange[])) => void;
  setPendingText: (v: string | null) => void;
  reloadPreviewIframe: () => void;
  onSaveComplete?: () => void;
}

async function performDirectSave(
  element: SelectedElement,
  ctx: DirectSaveContext,
): Promise<boolean> {
  const text = ctx.pendingTextRef.current;
  const changes = ctx.pendingChangesRef.current;
  if (!text && changes.length === 0) return false;
  if (!element.sourceLocation) return false;
  if (element.isCompositeText && text !== null) {
    ctx.setSourceMappingError(
      "This element combines multiple text fields. Select a single label line, or edit the component/source via Chat.",
    );
    return false;
  }
  if (text !== null && element.canDirectSaveText === false) {
    ctx.setSourceMappingError(
      "This text is rendered from data or props, not static JSX. Edit the query, props, or source file via Chat.",
    );
    return false;
  }
  ctx.setIsSaving(true);
  ctx.setSourceMappingError(null);
  try {
    const result = await designDirectSave(ctx.projectId, ctx.workspaceId, {
      sourceLocation: element.sourceLocation,
      changes: buildSavePayload(element, text, changes),
    });
    if (!result.success) {
      const failed = result.applied.find((a) => !a.success);
      const reason = failed?.reason ?? "Save failed";
      const isTextDriven = text !== null && /could not find text|no text content/i.test(reason);
      ctx.setSourceMappingError(
        isTextDriven
          ? "Text is data-driven (props/query), not a static JSX literal. Edit App.tsx, the query, or use Chat."
          : reason,
      );
      throw new Error(reason);
    }
    ctx.setPendingChanges([]);
    ctx.setPendingText(null);
    ctx.reloadPreviewIframe();
    ctx.onSaveComplete?.();
    return true;
  } catch (err) {
    console.error("[Visual Edit] Direct save failed:", err);
    return false;
  } finally {
    ctx.setIsSaving(false);
  }
}

interface UseVisualEditSaveOptions {
  projectId: string;
  workspaceId: string;
  pendingTextRef: React.MutableRefObject<string | null>;
  pendingChangesRef: React.MutableRefObject<PendingChange[]>;
  selectedElementRef: React.MutableRefObject<SelectedElement | null>;
  pendingReselectSelectorRef: React.MutableRefObject<string | null>;
  pendingAutoSaveRef: React.MutableRefObject<boolean>;
  setSourceMappingStatus: (
    v: SourceMappingStatus | ((prev: SourceMappingStatus) => SourceMappingStatus),
  ) => void;
  setSourceMappingError: (v: string | null) => void;
  setIsSaving: (v: boolean) => void;
  setPendingChanges: (v: PendingChange[] | ((prev: PendingChange[]) => PendingChange[])) => void;
  setPendingText: (v: string | null) => void;
  reloadPreviewIframe: () => void;
  onSaveComplete?: () => void;
}

export function useVisualEditSave({
  projectId,
  workspaceId,
  pendingTextRef,
  pendingChangesRef,
  selectedElementRef,
  pendingReselectSelectorRef,
  pendingAutoSaveRef,
  setSourceMappingStatus,
  setSourceMappingError,
  setIsSaving,
  setPendingChanges,
  setPendingText,
  reloadPreviewIframe,
  onSaveComplete,
}: UseVisualEditSaveOptions) {
  const performDirectSaveRef = useRef<(element: SelectedElement) => Promise<boolean>>(
    async () => false,
  );
  const ctx: DirectSaveContext = {
    projectId,
    workspaceId,
    pendingTextRef,
    pendingChangesRef,
    setSourceMappingError,
    setIsSaving,
    setPendingChanges,
    setPendingText,
    reloadPreviewIframe,
    onSaveComplete,
  };
  const wrappedDirectSave = useCallback(
    (element: SelectedElement) => performDirectSave(element, ctx),
    [projectId, workspaceId, reloadPreviewIframe, onSaveComplete],
  );
  performDirectSaveRef.current = wrappedDirectSave;
  const enableSourceMapping = useCallback(async (): Promise<boolean> => {
    const selector = selectedElementRef.current?.selector;
    if (!selector) return false;
    setSourceMappingError(null);
    setSourceMappingStatus("enabling");
    try {
      setSourceMappingStatus("restarting");
      await designEnableSourceMapping(projectId, workspaceId);
      pendingReselectSelectorRef.current = selector;
      pendingAutoSaveRef.current =
        pendingTextRef.current !== null || pendingChangesRef.current.length > 0;
      reloadPreviewIframe();
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("[Visual Edit] Enable source mapping failed:", message);
      setSourceMappingError(message);
      setSourceMappingStatus("missing");
      pendingAutoSaveRef.current = false;
      pendingReselectSelectorRef.current = null;
      return false;
    }
  }, [projectId, workspaceId, reloadPreviewIframe]);
  const directSave = useCallback(async (): Promise<boolean> => {
    const element = selectedElementRef.current;
    if (!element || (!pendingTextRef.current && pendingChangesRef.current.length === 0))
      return false;
    if (!element.sourceLocation) return enableSourceMapping();
    return performDirectSave(element, ctx);
  }, [enableSourceMapping]);
  return {
    performDirectSave: wrappedDirectSave,
    enableSourceMapping,
    directSave,
    performDirectSaveRef,
  };
}
