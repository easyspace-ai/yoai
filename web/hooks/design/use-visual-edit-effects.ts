"use client";

import { useEffect } from "react";
import type { SelectedElement } from "@/lib/design/visual-edit/types";
import type { SourceMappingStatus } from "@/hooks/design/use-visual-edit-state";

export function useVisualEditEffects({
  active,
  iframeRef,
  sendToIframe,
  selectedElement,
  setBridgeReady,
  setMode,
  setSelectedElement,
  setSelectedPanelId,
  setSourceMappingStatus,
  setSourceMappingError,
  enablePendingRef,
  pendingAutoSaveRef,
  pendingReselectSelectorRef,
}: {
  active: boolean;
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  sendToIframe: (msg: Record<string, unknown>) => void;
  selectedElement: SelectedElement | null;
  setBridgeReady: (v: boolean) => void;
  setMode: (mode: "idle" | "selecting" | "editing") => void;
  setSelectedElement: (el: SelectedElement | null) => void;
  setSelectedPanelId: (id: string | null) => void;
  setSourceMappingStatus: (
    v: SourceMappingStatus | ((prev: SourceMappingStatus) => SourceMappingStatus),
  ) => void;
  setSourceMappingError: (v: string | null) => void;
  enablePendingRef: React.MutableRefObject<boolean>;
  pendingAutoSaveRef: React.MutableRefObject<boolean>;
  pendingReselectSelectorRef: React.MutableRefObject<string | null>;
}) {
  useEffect(() => {
    if (active) {
      setMode("selecting");
      setSelectedElement(null);
      enablePendingRef.current = true;
      sendToIframe({ type: "visual-edit:enable-selection" });
    } else {
      setMode("idle");
      setSelectedElement(null);
      setSelectedPanelId(null);
      enablePendingRef.current = false;
      pendingAutoSaveRef.current = false;
      pendingReselectSelectorRef.current = null;
      setSourceMappingStatus("ready");
      setSourceMappingError(null);
      sendToIframe({ type: "visual-edit:disable-selection" });
    }
  }, [active, sendToIframe]);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    const handleLoad = () => {
      setBridgeReady(false);
      if (active) {
        enablePendingRef.current = true;
        sendToIframe({ type: "visual-edit:enable-selection" });
      }
    };
    iframe.addEventListener("load", handleLoad);
    return () => iframe.removeEventListener("load", handleLoad);
  }, [active, iframeRef, sendToIframe]);

  useEffect(() => {
    setSourceMappingStatus((cur) => {
      if (cur === "enabling" || cur === "restarting" || cur === "reconnecting") return cur;
      if (!selectedElement) return "ready";
      return selectedElement.sourceLocation ? "ready" : "missing";
    });
  }, [selectedElement?.selector, selectedElement?.sourceLocation]);
}
