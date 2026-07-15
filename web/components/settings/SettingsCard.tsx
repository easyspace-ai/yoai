"use client";

import { cn } from "@workbench/ui/utils";
import type { ReactNode } from "react";

interface SettingsCardProps {
  title: string;
  children: ReactNode;
  className?: string;
}

export function SettingsCard({ title, children, className }: SettingsCardProps) {
  return (
    <section
      className={cn(
        "rounded-xl border border-border bg-card/60 shadow-sm",
        className,
      )}
    >
      <div className="border-b border-border/60 px-5 py-3">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      </div>
      <div className="divide-y divide-border/40 px-2 py-1">{children}</div>
    </section>
  );
}
