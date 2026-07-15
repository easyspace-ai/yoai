"use client";

/**
 * @deprecated Replaced by DockviewSidebar in workbench-dockview-layout.tsx.
 * Kept for reference only. Do not use in new code.
 */

import { useMemo } from "react";
import { cn } from "@workbench/ui/utils";
import { Button } from "@workbench/ui/button";
import { Separator } from "@workbench/ui/separator";
import { useSidebarStore, type NavModule } from "@/stores/sidebar-store";
import { useI18n } from "@/lib/i18n";
import {
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebar,
  IconBook,
  IconRss,
  IconGitBranch,
  IconPencil,
  IconFolders,
  IconNetwork,
  IconSearch,
  IconFileText,
  IconBell,
  IconArrowsShuffle,
  IconList,
  IconUsers,
  IconRobot,
  IconMessage,
} from "@tabler/icons-react";

const SIDEBAR_COLLAPSED_WIDTH = 56;
const SIDEBAR_EXPANDED_WIDTH = 240;

interface SidebarItem {
  icon: React.ElementType;
  label: string;
}

interface SidebarSection {
  label: string;
  items: SidebarItem[];
}

type SidebarContentMap = Record<NavModule, { title: string; sections: SidebarSection[] }>;

function buildSidebarContent(t: ReturnType<typeof useI18n>["sidebar"]): SidebarContentMap {
  return {
    chat: {
      title: t.chat.title,
      sections: [
        {
          label: t.chat.conversations,
          items: [
            { icon: IconMessage, label: t.chat.allSessions },
            { icon: IconRobot, label: t.chat.agents },
          ],
        },
      ],
    },
    knowledge: {
      title: t.knowledge.title,
      sections: [
        {
          label: t.knowledge.browse,
          items: [
            { icon: IconFolders, label: t.knowledge.files },
            { icon: IconNetwork, label: t.knowledge.graph },
            { icon: IconSearch, label: t.knowledge.search },
          ],
        },
        {
          label: t.knowledge.vaults,
          items: [
            { icon: IconBook, label: t.knowledge.defaultVault },
          ],
        },
      ],
    },
    feed: {
      title: t.feed.title,
      sections: [
        {
          label: t.feed.folders,
          items: [
            { icon: IconRss, label: t.feed.allArticles },
            { icon: IconBell, label: t.feed.unread },
            { icon: IconFileText, label: t.feed.starred },
          ],
        },
      ],
    },
    workflow: {
      title: t.workflow.title,
      sections: [
        {
          label: t.workflow.nodes,
          items: [
            { icon: IconArrowsShuffle, label: t.workflow.triggers },
            { icon: IconRss, label: t.workflow.dataSources },
            { icon: IconPencil, label: t.workflow.aiProcessing },
            { icon: IconList, label: t.workflow.transforms },
          ],
        },
      ],
    },
    writing: {
      title: t.writing.title,
      sections: [
        {
          label: t.writing.documents,
          items: [
            { icon: IconFileText, label: t.writing.allDocuments },
            { icon: IconList, label: t.writing.templates },
          ],
        },
      ],
    },
    agents: {
      title: t.agents.title,
      sections: [
        {
          label: t.agents.manage,
          items: [
            { icon: IconUsers, label: t.agents.allAgents },
            { icon: IconRobot, label: t.agents.orgChart },
          ],
        },
      ],
    },
  };
}

export function AppSidebar() {
  const collapsed = useSidebarStore((s) => s.collapsed);
  const toggle = useSidebarStore((s) => s.toggle);
  const activeModule = useSidebarStore((s) => s.activeModule);
  const i18n = useI18n();
  const sidebarT = i18n.sidebar;

  const SIDEBAR_CONTENT = useMemo(() => buildSidebarContent(sidebarT), [sidebarT]);

  const content = SIDEBAR_CONTENT[activeModule];

  return (
    <aside
      className={cn(
        "h-full min-h-0 border-r border-border bg-sidebar hidden md:flex flex-col shrink-0",
        "transition-[width] duration-300 ease-out",
      )}
      style={{
        width: collapsed ? SIDEBAR_COLLAPSED_WIDTH : SIDEBAR_EXPANDED_WIDTH,
      }}
    >
      {/* Header */}
      <div
        className={cn(
          "flex items-center border-b border-sidebar-border px-2",
          collapsed ? "h-10 justify-center" : "h-10 justify-between",
        )}
      >
        {!collapsed && (
          <span className="text-xs font-semibold text-sidebar-foreground truncate sidebar-fade-in">
            {content.title}
          </span>
        )}
        <Button
          variant="ghost"
          size="icon"
          onClick={toggle}
          className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0"
        >
          {collapsed ? (
            <IconLayoutSidebar className="h-4 w-4" />
          ) : (
            <IconLayoutSidebarLeftCollapse className="h-4 w-4" />
          )}
          <span className="sr-only">{collapsed ? i18n.sidebar.expand : i18n.sidebar.collapse}</span>
        </Button>
      </div>

      {/* Content */}
      {!collapsed && (
        <nav className="flex-1 min-h-0 overflow-y-auto px-2 py-2">
          {content.sections.map((section) => (
            <div key={section.label} className="mb-3">
              <h4 className="mb-1 px-2 text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                {section.label}
              </h4>
              <div className="flex flex-col gap-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      className="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors text-left w-full"
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      )}

      {/* Collapsed icon-only navigation */}
      {collapsed && (
        <nav className="flex-1 min-h-0 overflow-y-auto py-2 flex flex-col items-center gap-1">
          {content.sections.flatMap((section, si) => [
            si > 0 ? <Separator key={`sep-${si}`} className="w-8 my-1" /> : null,
            ...section.items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  className="flex items-center justify-center rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-sidebar-accent transition-colors"
                  title={item.label}
                >
                  <Icon className="h-4 w-4" />
                  <span className="sr-only">{item.label}</span>
                </button>
              );
            }),
          ])}
        </nav>
      )}
    </aside>
  );
}
