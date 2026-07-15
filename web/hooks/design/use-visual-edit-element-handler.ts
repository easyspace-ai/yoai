"use client";

import { useCallback } from "react";
import type { SelectedElement } from "@/lib/design/visual-edit/types";
import type { SourceMappingStatus } from "@/hooks/design/use-visual-edit-state";

export function useVisualEditElementHandler({
  setSelectedPanelId,
  setSelectedElement,
  setMode,
  setSourceMappingStatus,
  setSourceMappingError,
  pendingAutoSaveRef,
  performDirectSaveRef,
}: {
  setSelectedPanelId: (id: string | null) => void;
  setSelectedElement: (el: SelectedElement | null) => void;
  setMode: (mode: "idle" | "selecting" | "editing") => void;
  setSourceMappingStatus: (
    v: SourceMappingStatus | ((prev: SourceMappingStatus) => SourceMappingStatus),
  ) => void;
  setSourceMappingError: (v: string | null) => void;
  pendingAutoSaveRef: React.MutableRefObject<boolean>;
  performDirectSaveRef: React.MutableRefObject<(element: SelectedElement) => Promise<boolean>>;
}) {
  return useCallback((element: SelectedElement) => {
    setSelectedPanelId(null);
    setSelectedElement(element);
    setMode("editing");
    setSourceMappingStatus((prev) => {
      if (prev === "enabling" || prev === "restarting" || prev === "reconnecting") return prev;
      return element.sourceLocation ? "ready" : "missing";
    });
    if (pendingAutoSaveRef.current && element.sourceLocation) {
      pendingAutoSaveRef.current = false;
      setSourceMappingStatus("ready");
      void performDirectSaveRef.current(element);
    } else if (pendingAutoSaveRef.current) {
      pendingAutoSaveRef.current = false;
      setSourceMappingError(
        "Source mapping is still unavailable after restart. Try Select parent or reload the preview.",
      );
      setSourceMappingStatus("missing");
    }
  }, []);
}
