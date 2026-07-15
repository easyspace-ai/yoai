"use client";

import { IconLoader } from "@tabler/icons-react";
import { Button } from "@workbench/ui/button";

export function PendingChangesFooter({
  isSaving,
  busy,
  onDiscard,
  onSave,
}: {
  isSaving: boolean;
  busy: boolean;
  onDiscard: () => void;
  onSave: () => void;
}) {
  let saveLabel = "Save";
  if (busy) saveLabel = "Enabling…";
  if (isSaving) saveLabel = "Saving…";
  return (
    <div className="border-t border-border/80 p-3">
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={onDiscard}
          disabled={isSaving}
        >
          Discard
        </Button>
        <Button size="sm" className="flex-1" onClick={onSave} disabled={isSaving || busy}>
          {(isSaving || busy) && <IconLoader className="h-3.5 w-3.5 animate-spin" />}
          {saveLabel}
        </Button>
      </div>
    </div>
  );
}
