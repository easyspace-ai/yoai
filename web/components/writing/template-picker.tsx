"use client";

import { useEffect } from "react";
import { cn } from "@workbench/ui/utils";
import { Button } from "@workbench/ui/button";
import { useWritingStore } from "@/stores/writing-store";
import { useI18n } from "@/lib/i18n";
import {
  IconFileText,
  IconBook,
  IconMail,
  IconFileAnalytics,
  IconPencil,
} from "@tabler/icons-react";

const TEMPLATE_ICONS: Record<string, React.ElementType> = {
  blog: IconPencil,
  tech: IconFileText,
  paper: IconBook,
  email: IconMail,
  report: IconFileAnalytics,
};

export function TemplatePicker() {
  const {
    templates,
    selectedTemplateId,
    templatesLoading,
    loadTemplates,
    selectTemplate,
  } = useWritingStore();
  const t = useI18n().writing.templatePicker;

  useEffect(() => {
    loadTemplates();
  }, []);

  return (
    <div className="flex flex-col h-full min-h-0 border-r border-border">
      <div className="flex items-center h-8 px-2 border-b border-border shrink-0">
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
          {t.templates}
        </span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto py-1">
        {templates.length === 0 && (
          <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
            <IconFileText className="h-6 w-6 text-muted-foreground/40 mb-1" />
            <p className="text-[11px] text-muted-foreground">{t.noTemplates}</p>
            <p className="text-[10px] text-muted-foreground/60 mt-0.5">
              {t.templatesHint}
            </p>
          </div>
        )}

        {templates.map((tpl) => {
          const isSelected = selectedTemplateId === tpl.id;
          const Icon = TEMPLATE_ICONS[tpl.name.toLowerCase()] || IconFileText;
          return (
            <button
              key={tpl.id}
              className={cn(
                "flex items-start gap-2 w-full px-3 py-2 text-left transition-colors border-b border-border/50 last:border-0",
                isSelected
                  ? "bg-primary/5"
                  : "hover:bg-accent",
              )}
              onClick={() =>
                selectTemplate(isSelected ? null : tpl.id)
              }
            >
              <Icon className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    "text-xs font-medium truncate",
                    isSelected ? "text-primary" : "text-foreground",
                  )}
                >
                  {tpl.name}
                </p>
                <p className="text-[10px] text-muted-foreground/70 line-clamp-2 mt-0.5">
                  {tpl.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
