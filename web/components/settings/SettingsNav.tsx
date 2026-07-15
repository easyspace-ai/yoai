"use client";

import { useMemo } from "react";
import { cn } from "@workbench/ui/utils";
import {
  IconWorld,
  IconBrain,
  IconPuzzle,
  IconPalette,
  IconKeyboard,
} from "@tabler/icons-react";
import { useSettingsStore, type SettingsCategory } from "@/stores/settings-store";
import { useI18n } from "@/lib/i18n";

interface SettingsNavProps {
  className?: string;
}

export function SettingsNav({ className }: SettingsNavProps) {
  const category = useSettingsStore((s) => s.category);
  const setCategory = useSettingsStore((s) => s.setCategory);
  const t = useI18n().settings.categories;
  const ariaLabel = useI18n().settings.ariaLabel;

  const CATEGORIES: { id: SettingsCategory; label: string; icon: React.ElementType }[] = useMemo(
    () => [
      { id: "general", label: t.general, icon: IconWorld },
      { id: "ai-model", label: t.aiModel, icon: IconBrain },
      { id: "skills", label: t.skills, icon: IconPuzzle },
      { id: "appearance", label: t.appearance, icon: IconPalette },
      { id: "shortcuts", label: t.shortcuts, icon: IconKeyboard },
    ],
    [t],
  );

  return (
    <nav
      className={cn(
        "flex flex-col gap-0.5 p-2",
        className,
      )}
      aria-label={ariaLabel}
    >
      {CATEGORIES.map((item) => {
        const Icon = item.icon;
        const isActive = category === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setCategory(item.id)}
            className={cn(
              "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium transition-colors",
              isActive
                ? "bg-accent text-accent-foreground shadow-sm ring-1 ring-border/80"
                : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
            )}
          >
            <Icon className="h-4 w-4 shrink-0 opacity-70" />
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}
