"use client";

import { useVisualEditSave } from "@/hooks/design/use-visual-edit-save";
import { useVisualEditActions } from "@/hooks/design/use-visual-edit-actions";
import { useVisualEditMessageHandler } from "@/hooks/design/use-visual-edit-messages";
import { useVisualEditEffects } from "@/hooks/design/use-visual-edit-effects";
import { useVisualEditIframe } from "@/hooks/design/use-visual-edit-iframe";
import { useVisualEditElementHandler } from "@/hooks/design/use-visual-edit-element-handler";
import { useVisualEditState, type SourceMappingStatus } from "@/hooks/design/use-visual-edit-state";

export type { SourceMappingStatus };

interface UseVisualEditOptions {
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  projectId: string;
  workspaceId: string;
  previewUrl?: string | null;
  previewOrigin?: string | null;
  active: boolean;
  onSaveComplete?: () => void;
}

export function useVisualEdit({
  iframeRef,
  projectId,
  workspaceId,
  previewUrl,
  previewOrigin = null,
  active,
  onSaveComplete,
}: UseVisualEditOptions) {
  const s = useVisualEditState();
  const { sendToIframe, reloadPreviewIframe } = useVisualEditIframe({
    iframeRef,
    previewUrl,
    setBridgeReady: s.setBridgeReady,
    setSourceMappingStatus: s.setSourceMappingStatus,
  });
  const { performDirectSaveRef, enableSourceMapping, directSave } = useVisualEditSave({
    projectId,
    workspaceId,
    pendingTextRef: s.pendingTextRef,
    pendingChangesRef: s.pendingChangesRef,
    selectedElementRef: s.selectedElementRef,
    pendingReselectSelectorRef: s.pendingReselectSelectorRef,
    pendingAutoSaveRef: s.pendingAutoSaveRef,
    setSourceMappingStatus: s.setSourceMappingStatus,
    setSourceMappingError: s.setSourceMappingError,
    setIsSaving: s.setIsSaving,
    setPendingChanges: s.setPendingChanges,
    setPendingText: s.setPendingText,
    reloadPreviewIframe,
    onSaveComplete,
  });
  const handleElementSelected = useVisualEditElementHandler({
    setSelectedPanelId: s.setSelectedPanelId,
    setSelectedElement: s.setSelectedElement,
    setMode: s.setMode,
    setSourceMappingStatus: s.setSourceMappingStatus,
    setSourceMappingError: s.setSourceMappingError,
    pendingAutoSaveRef: s.pendingAutoSaveRef,
    performDirectSaveRef,
  });
  useVisualEditMessageHandler({
    iframeRef,
    previewOrigin,
    active,
    sendToIframe,
    sourceMappingStatus: s.sourceMappingStatus,
    setBridgeReady: s.setBridgeReady,
    setSourceMappingStatus: s.setSourceMappingStatus,
    setSelectedPanelId: s.setSelectedPanelId,
    setSelectedElement: s.setSelectedElement,
    setMode: s.setMode,
    handleElementSelected,
    enablePendingRef: s.enablePendingRef,
    pendingReselectSelectorRef: s.pendingReselectSelectorRef,
  });
  useVisualEditEffects({
    active,
    iframeRef,
    sendToIframe,
    selectedElement: s.selectedElement,
    setBridgeReady: s.setBridgeReady,
    setMode: s.setMode,
    setSelectedElement: s.setSelectedElement,
    setSelectedPanelId: s.setSelectedPanelId,
    setSourceMappingStatus: s.setSourceMappingStatus,
    setSourceMappingError: s.setSourceMappingError,
    enablePendingRef: s.enablePendingRef,
    pendingAutoSaveRef: s.pendingAutoSaveRef,
    pendingReselectSelectorRef: s.pendingReselectSelectorRef,
  });
  const actions = useVisualEditActions({
    active,
    sendToIframe,
    setMode: s.setMode,
    setSelectedElement: s.setSelectedElement,
    setSelectedPanelId: s.setSelectedPanelId,
    setPendingChanges: s.setPendingChanges,
    setPendingText: s.setPendingText,
  });
  return {
    mode: s.mode,
    selectedElement: s.selectedElement,
    selectedPanelId: s.selectedPanelId,
    bridgeReady: s.bridgeReady,
    sourceMappingStatus: s.sourceMappingStatus,
    sourceMappingError: s.sourceMappingError,
    hasPendingChanges: s.hasPendingChanges,
    isSaving: s.isSaving,
    ...actions,
    directSave,
    enableSourceMapping,
  };
}
