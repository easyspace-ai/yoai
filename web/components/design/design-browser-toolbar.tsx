"use client";

import { IconExternalLink, IconRefresh } from "@tabler/icons-react";
import { Button } from "@workbench/ui/button";
import { Input } from "@workbench/ui/input";

export function DesignBrowserToolbar({
  previewUrl,
  onRefresh,
}: {
  previewUrl: string;
  onRefresh: () => void;
}) {
  return (
    <div className="flex items-center gap-1.5 w-full">
      <Input
        className="h-6 min-w-[120px] flex-1 font-mono text-xs"
        value={previewUrl}
        readOnly
      />
      <Button
        variant="ghost"
        size="sm"
        className="h-6 w-6 p-0 shrink-0"
        onClick={() => window.open(previewUrl, "_blank", "noopener,noreferrer")}
        title="Open in new tab"
      >
        <IconExternalLink className="h-3.5 w-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="h-6 w-6 p-0 shrink-0"
        onClick={onRefresh}
        title="Refresh"
      >
        <IconRefresh className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}
