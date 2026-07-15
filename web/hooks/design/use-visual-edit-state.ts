"use client";

import { useRef, useState } from "react";
import type {
  PendingChange,
  SelectedElement,
  VisualEditMode,
} from "@/lib/design/visual-edit/types";

export type SourceMappingStatus = "ready" | "missing" | "enabling" | "restarting" | "reconnecting";

export function useVisualEditState() {
  const [mode, setMode] = useState<VisualEditMode>("idle");
  const [selectedElement, setSelectedElement] = useState<SelectedElement | null>(null);
  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(null);
  const [bridgeReady, setBridgeReady] = useState(false);
  const [sourceMappingStatus, setSourceMappingStatus] = useState<SourceMappingStatus>("ready");
  const [sourceMappingError, setSourceMappingError] = useState<string | null>(null);
  const [pendingChanges, setPendingChanges] = useState<PendingChange[]>([]);
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const enablePendingRef = useRef(false);
  const pendingReselectSelectorRef = useRef<string | null>(null);
  const pendingAutoSaveRef = useRef(false);
  const selectedElementRef = useRef<SelectedElement | null>(null);
  const pendingChangesRef = useRef<PendingChange[]>([]);
  const pendingTextRef = useRef<string | null>(null);
  selectedElementRef.current = selectedElement;
  pendingChangesRef.current = pendingChanges;
  pendingTextRef.current = pendingText;
  const hasPendingChanges = pendingChanges.length > 0 || pendingText !== null;
  return {
    mode,
    setMode,
    selectedElement,
    setSelectedElement,
    selectedPanelId,
    setSelectedPanelId,
    bridgeReady,
    setBridgeReady,
    sourceMappingStatus,
    setSourceMappingStatus,
    sourceMappingError,
    setSourceMappingError,
    pendingChanges,
    setPendingChanges,
    pendingText,
    setPendingText,
    isSaving,
    setIsSaving,
    enablePendingRef,
    pendingReselectSelectorRef,
    pendingAutoSaveRef,
    selectedElementRef,
    pendingChangesRef,
    pendingTextRef,
    hasPendingChanges,
  };
}
