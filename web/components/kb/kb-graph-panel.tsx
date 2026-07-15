"use client";

import { IconNetwork } from "@tabler/icons-react";

/**
 * Knowledge graph panel — placeholder for graph visualization.
 *
 * Extracted from GraphView into a dockview-compatible wrapper.
 * The panel close button is provided by the dockview tab itself.
 */
export function KbGraphPanel() {
  return (
    <div className="flex flex-col h-full min-h-0 bg-background">
      {/* Header */}
      <div className="flex items-center justify-between h-8 px-2 border-b border-border shrink-0">
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
          <IconNetwork className="h-3 w-3" />
          Graph
        </span>
      </div>

      {/* Graph area */}
      <div className="flex-1 min-h-0 flex items-center justify-center">
        <div className="text-center px-4">
          <IconNetwork className="h-10 w-10 text-muted-foreground/40 mx-auto mb-2" />
          <p className="text-xs text-muted-foreground">
            Knowledge graph visualization
          </p>
          <p className="text-[11px] text-muted-foreground/60 mt-1">
            Links between notes will appear here.
          </p>
          <p className="text-[10px] text-muted-foreground/40 mt-1">
            D3.js integration coming soon
          </p>
        </div>
      </div>
    </div>
  );
}
