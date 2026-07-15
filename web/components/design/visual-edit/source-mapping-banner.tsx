"use client";

import { IconLoader } from "@tabler/icons-react";
import { Button } from "@workbench/ui/button";
import type { SourceMappingStatus } from "@/hooks/design/use-visual-edit-state";
import type { SelectedElement } from "@/lib/design/visual-edit/types";

function sourceMappingLabel(status: SourceMappingStatus): string | null {
  switch (status) {
    case "enabling":
      return "Enabling source mapping…";
    case "restarting":
      return "Restarting dev server…";
    case "reconnecting":
      return "Reconnecting preview bridge after reload…";
    case "missing":
      return "Direct save needs source mapping";
    default:
      return null;
  }
}

export function SourceMappingBanner({
  selectedElement,
  status,
  error,
  busy,
  onEnableSourceMapping,
}: {
  selectedElement: SelectedElement;
  status: SourceMappingStatus;
  error: string | null;
  busy: boolean;
  onEnableSourceMapping: () => void;
}) {
  const label = sourceMappingLabel(status);
  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 px-2 py-2 dark:border-amber-900 dark:bg-amber-950/40">
      <p className="font-mono text-[11px] text-amber-900 dark:text-amber-100">
        &lt;{selectedElement.tagName}&gt;{" "}
        {selectedElement.sourceLocation ? "source mapped" : "no source map"}
      </p>
      {label && <p className="mt-1 text-[10px] text-amber-800 dark:text-amber-200">{label}</p>}
      {status === "missing" && !busy && (
        <p className="mt-1 text-[10px] text-amber-700 dark:text-amber-300">
          Save will restart the dev server once, then re-select the element.
        </p>
      )}
      {error && <p className="mt-1 text-[10px] text-red-600">{error}</p>}
      {status === "missing" && !busy && (
        <Button
          variant="outline"
          size="sm"
          className="mt-2 h-7 w-full text-[10px]"
          onClick={() => void onEnableSourceMapping()}
        >
          Enable source mapping
        </Button>
      )}
      {busy && (
        <div className="mt-2 flex items-center gap-2 text-[10px] text-amber-800 dark:text-amber-200">
          <IconLoader className="h-3.5 w-3.5 animate-spin" />
          {status === "restarting" ? "Restarting…" : "Enabling…"}
        </div>
      )}
    </div>
  );
}
