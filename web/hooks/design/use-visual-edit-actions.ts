"use client";

import { useCallback } from "react";
import type { PendingChange, SelectedElement } from "@/lib/design/visual-edit/types";

export function useVisualEditActions({
  active,
  sendToIframe,
  setMode,
  setSelectedElement,
  setSelectedPanelId,
  setPendingChanges,
  setPendingText,
}: {
  active: boolean;
  sendToIframe: (msg: Record<string, unknown>) => void;
  setMode: (mode: "idle" | "selecting" | "editing") => void;
  setSelectedElement: (el: SelectedElement | null) => void;
  setSelectedPanelId: (id: string | null) => void;
  setPendingChanges: (v: PendingChange[] | ((prev: PendingChange[]) => PendingChange[])) => void;
  setPendingText: (v: string | null) => void;
}) {
  const selectParent = useCallback(() => {
    sendToIframe({ type: "visual-edit:select-parent" });
  }, [sendToIframe]);

  const deselectElement = useCallback(() => {
    setSelectedElement(null);
    setSelectedPanelId(null);
    setMode(active ? "selecting" : "idle");
    setPendingChanges([]);
    setPendingText(null);
    sendToIframe({ type: "visual-edit:deselect" });
  }, [active, sendToIframe, setMode, setSelectedElement, setSelectedPanelId, setPendingChanges, setPendingText]);

  const applyLiveStyle = useCallback(
    (property: string, value: string) => {
      sendToIframe({ type: "visual-edit:apply-style", property, value });
      setPendingChanges((prev) => {
        const idx = prev.findIndex((c) => c.property === property);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { property, value };
          return next;
        }
        return [...prev, { property, value }];
      });
    },
    [sendToIframe, setPendingChanges],
  );

  const applyLiveText = useCallback(
    (text: string) => {
      sendToIframe({ type: "visual-edit:apply-text", text });
      setPendingText(text);
    },
    [sendToIframe, setPendingText],
  );

  const discardChanges = useCallback(() => {
    sendToIframe({ type: "visual-edit:revert-changes" });
    setPendingChanges([]);
    setPendingText(null);
  }, [sendToIframe, setPendingChanges, setPendingText]);

  return { selectParent, deselectElement, applyLiveStyle, applyLiveText, discardChanges };
}
