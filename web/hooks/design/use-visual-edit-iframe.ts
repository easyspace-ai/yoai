"use client";

import { useCallback } from "react";
import type { SourceMappingStatus } from "@/hooks/design/use-visual-edit-state";

export function useVisualEditIframe({
  iframeRef,
  previewUrl,
  setBridgeReady,
  setSourceMappingStatus,
}: {
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  previewUrl?: string | null;
  setBridgeReady: (v: boolean) => void;
  setSourceMappingStatus: (
    v: SourceMappingStatus | ((prev: SourceMappingStatus) => SourceMappingStatus),
  ) => void;
}) {
  const sendToIframe = useCallback(
    (message: Record<string, unknown>) => {
      iframeRef.current?.contentWindow?.postMessage(message, "*");
    },
    [iframeRef],
  );

  const reloadPreviewIframe = useCallback(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    const base = previewUrl ?? iframe.src;
    if (!base) return;
    try {
      const url = new URL(base, window.location.origin);
      url.searchParams.set("_ve", Date.now().toString());
      iframe.src = url.toString();
    } catch {
      iframe.src = `${base}${base.includes("?") ? "&" : "?"}_ve=${Date.now()}`;
    }
    setBridgeReady(false);
    setSourceMappingStatus("reconnecting");
  }, [iframeRef, previewUrl]);

  return { sendToIframe, reloadPreviewIframe };
}
