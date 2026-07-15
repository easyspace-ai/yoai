"use client";

import { cn } from "@workbench/ui/utils";
import type { ReactNode } from "react";

interface SettingRowProps {
  title: string;
  description?: string;
  control: ReactNode;
  /** Renders control below title+description (full-width layout) */
  wideControl?: boolean;
  className?: string;
}

export function SettingRow({
  title,
  description,
  control,
  wideControl = false,
  className,
}: SettingRowProps) {
  return (
    <div
      className={cn(
        "flex gap-3 px-3 py-3.5",
        wideControl
          ? "flex-col"
          : "flex-col sm:flex-row sm:items-center sm:justify-between sm:gap-6",
        className,
      )}
    >
      <div
        className={cn(
          "min-w-0",
          wideControl ? "w-full" : "flex-1",
        )}
      >
        <div className="text-[13px] font-medium text-foreground">{title}</div>
        {description && (
          <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      <div
        className={cn(
          "min-w-0",
          wideControl
            ? "w-full mt-1"
            : "shrink-0 flex justify-end",
        )}
      >
        {control}
      </div>
    </div>
  );
}
