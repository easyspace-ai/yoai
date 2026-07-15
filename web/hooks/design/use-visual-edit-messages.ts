"use client";

import { useEffect } from "react";
import { isPreviewIframeMessage } from "@/lib/design/preview-iframe-bridge";
import type { BridgeToParentMessage, SelectedElement } from "@/lib/design/visual-edit/types";
import type { SourceMappingStatus } from "@/hooks/design/use-visual-edit-state";

export function useVisualEditMessageHandler({
  iframeRef,
  previewOrigin,
  active,
  sendToIframe,
  sourceMappingStatus,
  setBridgeReady,
  setSourceMappingStatus,
  setSelectedPanelId,
  setSelectedElement,
  setMode,
  handleElementSelected,
  enablePendingRef,
  pendingReselectSelectorRef,
}: {
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  previewOrigin: string | null;
  active: boolean;
  sendToIframe: (msg: Record<string, unknown>) => void;
  sourceMappingStatus: SourceMappingStatus;
  setBridgeReady: (v: boolean) => void;
  setSourceMappingStatus: (
    v: SourceMappingStatus | ((prev: SourceMappingStatus) => SourceMappingStatus),
  ) => void;
  setSelectedPanelId: (id: string | null) => void;
  setSelectedElement: (el: SelectedElement | null) => void;
  setMode: (mode: "idle" | "selecting" | "editing") => void;
  handleElementSelected: (el: SelectedElement) => void;
  enablePendingRef: React.MutableRefObject<boolean>;
  pendingReselectSelectorRef: React.MutableRefObject<string | null>;
}) {
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isPreviewIframeMessage(event, iframeRef, previewOrigin)) return;
      const msg = event.data as BridgeToParentMessage;
      if (!msg || !msg.type || !msg.type.startsWith("visual-edit:")) return;
      const { type } = msg;
      if (type === "visual-edit:ready") {
        setBridgeReady(true);
        if (sourceMappingStatus === "reconnecting") setSourceMappingStatus("ready");
        if (enablePendingRef.current) {
          enablePendingRef.current = false;
          sendToIframe({ type: "visual-edit:enable-selection" });
        }
        if (pendingReselectSelectorRef.current) {
          const sel = pendingReselectSelectorRef.current;
          pendingReselectSelectorRef.current = null;
          sendToIframe({ type: "visual-edit:highlight-element", selector: sel });
        }
        return;
      }
      if (type === "visual-edit:panel-selected") {
        setSelectedPanelId(msg.panelId);
        setSelectedElement(null);
        setMode("editing");
        return;
      }
      if (type === "visual-edit:element-selected") {
        handleElementSelected(msg.element);
        return;
      }
      if (type === "visual-edit:element-deselected") {
        setSelectedElement(null);
        setMode(active ? "selecting" : "idle");
        setSourceMappingStatus("ready");
        return;
      }
      if (type === "visual-edit:parent-selected") {
        setSelectedElement(msg.element);
        setSourceMappingStatus((prev) => {
          if (prev === "enabling" || prev === "restarting" || prev === "reconnecting") return prev;
          if (!msg.element) return "ready";
          return msg.element.sourceLocation ? "ready" : "missing";
        });
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [active, iframeRef, previewOrigin, sendToIframe, sourceMappingStatus]);
}
