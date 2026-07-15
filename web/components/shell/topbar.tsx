"use client";

import { useEffect, useMemo } from "react";
import { cn } from "@workbench/ui/utils";
import { Button } from "@workbench/ui/button";
import { useNavigate, useLocation } from "react-router-dom";
import type { NavModule } from "@/stores/sidebar-store";
import { useSidebarStore } from "@/stores/sidebar-store";
import { useCommandStore } from "@/stores/command-store";
import { useI18n } from "@/lib/i18n";
import {
  IconBook,
  IconRss,
  IconGitBranch,
  IconPencil,
  IconUsers,
  IconMessage,
  IconSearch,
  IconSettings,
} from "@tabler/icons-react";

export function Topbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const activeModule = useSidebarStore((s) => s.activeModule);
  const setActiveModule = useSidebarStore((s) => s.setActiveModule);
  const collapsed = useSidebarStore((s) => s.collapsed);
  const toggleCommand = useCommandStore((s) => s.toggle);
  const t = useI18n().shell.topbar;

  const NAV_ITEMS: { id: NavModule; label: string; icon: React.ElementType }[] = useMemo(
    () => [
      { id: "chat", label: t.chat, icon: IconMessage },
      { id: "knowledge", label: t.knowledge, icon: IconBook },
      { id: "feed", label: t.feed, icon: IconRss },
      { id: "workflow", label: t.workflow, icon: IconGitBranch },
      { id: "writing", label: t.writing, icon: IconPencil },
      { id: "agents", label: t.agents, icon: IconUsers },
    ],
    [t],
  );

  // Sync sidebar activeModule with current route
  useEffect(() => {
    const module = location.pathname.split("/")[1] as NavModule;
    if (module && ["chat", "knowledge", "feed", "workflow", "writing", "agents"].includes(module)) {
      setActiveModule(module);
    }
  }, [location.pathname, setActiveModule]);

  return (
    <header
      className={cn(
        "flex h-10 items-center gap-1 border-b border-border bg-background px-2 shrink-0",
        collapsed ? "pl-16" : "",
      )}
    >
      {/* App name when sidebar collapsed */}
      {collapsed && (
        <span className="text-sm font-semibold text-foreground mr-2">
          WB
        </span>
      )}

      {/* Module tabs */}
      <nav className="flex items-center gap-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeModule === item.id;
          return (
            <Button
              key={item.id}
              variant={isActive ? "secondary" : "ghost"}
              size="sm"
              onClick={() => { setActiveModule(item.id); navigate(`/${item.id}`); }}
              className="h-7 gap-1.5 px-2.5 text-xs"
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </Button>
          );
        })}
      </nav>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Right side actions */}
      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={toggleCommand}>
        <IconSearch className="h-3.5 w-3.5" />
        <span className="sr-only">{t.search}</span>
      </Button>
      <Button variant="ghost" size="icon" className="h-7 w-7">
        <IconSettings className="h-3.5 w-3.5" />
        <span className="sr-only">{t.settings}</span>
      </Button>
    </header>
  );
}
