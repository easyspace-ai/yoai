"use client";

import { cn } from "@workbench/ui/utils";
import { useWorkflowStore, type NodeCategory, type NodeTypeInfo } from "@/stores/workflow-store";
import { useI18n } from "@/lib/i18n";
import {
  IconClock,
  IconWebhook,
  IconPlayerPlay,
  IconRss,
  IconWorld,
  IconFolderOpen,
  IconSearch,
  IconFileText,
  IconLanguage,
  IconTag,
  IconFingerprint,
  IconPencil,
  IconFilter,
  IconCopyX,
  IconTemplate,
  IconArrowsLeftRight,
  IconRepeat,
  IconGitBranch,
  IconGitMerge,
  IconHourglass,
  IconBook,
  IconFileDownload,
  IconUpload,
  IconMessage,
  IconSend,
  IconMail,
  IconBell,
  IconBellRinging,
  IconChevronDown,
} from "@tabler/icons-react";
import { useState } from "react";

const CATEGORY_ICONS: Record<NodeCategory, React.ElementType> = {
  trigger: IconPlayerPlay,
  source: IconRss,
  ai: IconPencil,
  transform: IconArrowsLeftRight,
  flow: IconGitBranch,
  store: IconBook,
  notify: IconBell,
};

const ICON_MAP: Record<string, React.ElementType> = {
  IconClock,
  IconWebhook,
  IconPlayerPlay,
  IconRss,
  IconWorld,
  IconFolderOpen,
  IconSearch,
  IconFileText,
  IconLanguage,
  IconTag,
  IconFingerprint,
  IconPencil,
  IconFilter,
  IconCopyX,
  IconTemplate,
  IconArrowsLeftRight,
  IconRepeat,
  IconGitBranch,
  IconGitMerge,
  IconHourglass,
  IconBook,
  IconFileDownload,
  IconUpload,
  IconMessage,
  IconSend,
  IconMail,
  IconBell,
  IconBellRinging,
};

export function NodePalette() {
  const { nodePalette, addNode } = useWorkflowStore();
  const t = useI18n().workflow.nodePalette;
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const categories = Array.from(new Set(nodePalette.map((n) => n.category)));

  const toggleCategory = (cat: string) => {
    setCollapsed((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const handleDragStart = (e: React.DragEvent, nodeType: NodeTypeInfo) => {
    e.dataTransfer.setData("application/workflow-node", nodeType.type);
    e.dataTransfer.effectAllowed = "move";
  };

  const getCategoryLabel = (cat: NodeCategory): string => {
    const labels: Record<NodeCategory, string> = {
      trigger: t.triggers,
      source: t.dataSources,
      ai: t.aiProcessing,
      transform: t.transforms,
      flow: t.flowControl,
      store: t.storage,
      notify: t.notifications,
    };
    return labels[cat] || cat;
  };

  return (
    <div className="flex flex-col h-full min-h-0 border-r border-border">
      <div className="flex items-center h-8 px-2 border-b border-border shrink-0">
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
          {t.nodes}
        </span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto py-1">
        {categories.map((cat) => {
          const CatIcon = CATEGORY_ICONS[cat];
          const isCollapsed = collapsed[cat];
          const items = nodePalette.filter((n) => n.category === cat);
          return (
            <div key={cat}>
              <button
                className="flex items-center gap-1.5 w-full h-7 px-2 text-[11px] font-medium text-muted-foreground uppercase tracking-wider hover:bg-accent transition-colors"
                onClick={() => toggleCategory(cat)}
              >
                <IconChevronDown
                  className={cn(
                    "h-3 w-3 transition-transform",
                    isCollapsed && "-rotate-90",
                  )}
                />
                {CatIcon && <CatIcon className="h-3 w-3" />}
                {getCategoryLabel(cat)}
              </button>

              {!isCollapsed &&
                items.map((item) => {
                  const Icon = ICON_MAP[item.icon] || IconFileText;
                  return (
                    <div
                      key={item.type}
                      className="flex items-center gap-2 h-7 px-4 mx-1 rounded-sm text-xs text-muted-foreground hover:bg-accent hover:text-foreground cursor-grab active:cursor-grabbing transition-colors"
                      draggable
                      onDragStart={(e) => handleDragStart(e, item)}
                      title={item.description}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </div>
                  );
                })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
