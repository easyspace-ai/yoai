"use client";

import { useState, useEffect } from "react";
import { cn } from "@workbench/ui/utils";
import { useI18n } from "@/lib/i18n";

export function StatusBar() {
  const t = useI18n();
  const [time, setTime] = useState("");

  useEffect(() => {
    setTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    const timer = setInterval(() => {
      setTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  return (
    <footer className="flex h-6 items-center gap-3 border-t border-border bg-muted/30 px-3 text-[11px] text-muted-foreground shrink-0">
      <span className="flex items-center gap-1.5">
        <span className={cn("h-1.5 w-1.5 rounded-full bg-success")} />
        {t.shell.statusBar.connected}
      </span>
      <span className="flex-1" />
      <span>{time}</span>
    </footer>
  );
}
