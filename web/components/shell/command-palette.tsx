"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { cn } from "@workbench/ui/utils";
import { Input } from "@workbench/ui/input";
import { Badge } from "@workbench/ui/badge";
import { useSidebarStore, type NavModule } from "@/stores/sidebar-store";
import { useCommandStore } from "@/stores/command-store";
import { useI18n } from "@/lib/i18n";
import {
  IconSearch,
  IconBook,
  IconRss,
  IconGitBranch,
  IconPencil,
  IconFileText,
  IconPlus,
  IconFolders,
  IconWorld,
  IconTerminal2,
  IconSettings,
  IconArrowRight,
  IconStar,
  IconCornerDownLeft,
  IconX,
} from "@tabler/icons-react";

interface CommandItem {
  id: string;
  label: string;
  description: string;
  icon: React.ElementType;
  category: string;
  action: () => void;
}

export function CommandPalette() {
  const { open, setOpen } = useCommandStore();
  const t = useI18n().shell.commandPalette;
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const { setActiveModule } = useSidebarStore();

  // Collect all commands
  const getCommands = useCallback((): CommandItem[] => {
    const navigate = (module: NavModule) => {
      setActiveModule(module);
      setOpen(false);
    };

    return [
      // Navigation
      {
        id: "nav-knowledge",
        label: "Go to Knowledge Base",
        description: "Browse and edit notes",
        icon: IconBook,
        category: "Navigation",
        action: () => navigate("knowledge"),
      },
      {
        id: "nav-feed",
        label: "Go to RSS Feed",
        description: "Read subscribed articles",
        icon: IconRss,
        category: "Navigation",
        action: () => navigate("feed"),
      },
      {
        id: "nav-workflow",
        label: "Go to Workflows",
        description: "Manage content automation",
        icon: IconGitBranch,
        category: "Navigation",
        action: () => navigate("workflow"),
      },
      {
        id: "nav-writing",
        label: "Go to AI Writing",
        description: "Write with AI assistance",
        icon: IconPencil,
        category: "Navigation",
        action: () => navigate("writing"),
      },

      // Quick actions - Knowledge
      {
        id: "kb-new-note",
        label: "New Note",
        description: "Create a new markdown note",
        icon: IconPlus,
        category: "Knowledge",
        action: () => {
          navigate("knowledge");
          // Trigger new file creation via store
        },
      },
      {
        id: "kb-search-files",
        label: "Search Files",
        description: "Full-text search across vaults",
        icon: IconSearch,
        category: "Knowledge",
        action: () => {
          navigate("knowledge");
        },
      },

      // Quick actions - Feed
      {
        id: "feed-add-source",
        label: "Add RSS Feed",
        description: "Subscribe to a new feed",
        icon: IconWorld,
        category: "Feed",
        action: () => {
          navigate("feed");
        },
      },
      {
        id: "feed-import-opml",
        label: "Import OPML",
        description: "Import feeds from OPML file",
        icon: IconFileText,
        category: "Feed",
        action: () => {
          navigate("feed");
        },
      },

      // Quick actions - Workflow
      {
        id: "wf-new-workflow",
        label: "New Workflow",
        description: "Create a content automation workflow",
        icon: IconPlus,
        category: "Workflow",
        action: () => {
          navigate("workflow");
        },
      },
      {
        id: "wf-view-logs",
        label: "View Execution Logs",
        description: "Check workflow run history",
        icon: IconTerminal2,
        category: "Workflow",
        action: () => {
          navigate("workflow");
        },
      },

      // Quick actions - Writing
      {
        id: "wr-new-doc",
        label: "New Document",
        description: "Start a new writing project",
        icon: IconPlus,
        category: "Writing",
        action: () => {
          navigate("writing");
        },
      },
      {
        id: "wr-ai-chat",
        label: "Open AI Chat",
        description: "Chat with AI about your document",
        icon: IconStar,
        category: "Writing",
        action: () => {
          navigate("writing");
        },
      },

      // Cross-module
      {
        id: "cross-rss-to-kb",
        label: "Save RSS Article to Knowledge Base",
        description: "Convert current article to a note",
        icon: IconArrowRight,
        category: "Cross-Module",
        action: () => {
          // Will be implemented with actual data flow
          setOpen(false);
        },
      },
      {
        id: "cross-kb-to-workflow",
        label: "Add KB File to Workflow",
        description: "Use a note as workflow input",
        icon: IconArrowRight,
        category: "Cross-Module",
        action: () => {
          setOpen(false);
        },
      },
    ];
  }, [setActiveModule]);

  const commands = getCommands();

  const filtered = query.trim()
    ? commands.filter(
        (cmd) =>
          cmd.label.toLowerCase().includes(query.toLowerCase()) ||
          cmd.description.toLowerCase().includes(query.toLowerCase()) ||
          cmd.category.toLowerCase().includes(query.toLowerCase()),
      )
    : commands;

  // Keyboard bindings
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen(!open);
        if (!open) {
          setQuery("");
          setSelectedIndex(0);
        }
      }
      if (!open) return;

      if (e.key === "Escape") {
        setOpen(false);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(i + 1, filtered.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (filtered[selectedIndex]) {
          filtered[selectedIndex].action();
        }
      }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [open, filtered, selectedIndex]);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
      setSelectedIndex(0);
    }
  }, [open]);

  // Scroll selected into view
  useEffect(() => {
    if (listRef.current) {
      const selected = listRef.current.children[selectedIndex] as HTMLElement;
      if (selected) {
        selected.scrollIntoView({ block: "nearest" });
      }
    }
  }, [selectedIndex]);

  if (!open) return null;

  // Group by category
  const grouped = new Map<string, CommandItem[]>();
  for (const cmd of filtered) {
    const group = grouped.get(cmd.category) || [];
    group.push(cmd);
    grouped.set(cmd.category, group);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] bg-black/20">
      <div className="w-[520px] bg-popover border border-border rounded-lg shadow-xl overflow-hidden">
        {/* Search input */}
        <div className="flex items-center gap-2 px-3 h-11 border-b border-border">
          <IconSearch className="h-4 w-4 text-muted-foreground shrink-0" />
          <Input
            ref={inputRef}
            className="flex-1 h-7 text-sm border-0 bg-transparent focus-visible:ring-0 px-0"
            placeholder={t.placeholder}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
          />
          <kbd className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded font-mono">
            esc
          </kbd>
        </div>

        {/* Results */}
        <div
          ref={listRef}
          className="max-h-80 overflow-y-auto py-1"
        >
          {filtered.length === 0 && (
            <div className="px-4 py-8 text-center">
              <p className="text-sm text-muted-foreground">{t.noResults}</p>
            </div>
          )}

          {Array.from(grouped.entries()).map(([category, items]) => (
            <div key={category}>
              <div className="px-3 py-1.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                {category}
              </div>
              {items.map((item) => {
                const globalIndex = filtered.indexOf(item);
                const isSelected = globalIndex === selectedIndex;
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    className={cn(
                      "flex items-center gap-3 w-full px-3 py-2 text-left transition-colors",
                      isSelected
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                    onClick={item.action}
                    onMouseEnter={() => setSelectedIndex(globalIndex)}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{item.label}</p>
                      <p className="text-[11px] text-muted-foreground/70">
                        {item.description}
                      </p>
                    </div>
                    {isSelected && (
                      <IconCornerDownLeft className="h-3 w-3 text-muted-foreground" />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-3 px-3 h-7 border-t border-border text-[10px] text-muted-foreground">
          <span>↑↓ Navigate</span>
          <span>↵ Select</span>
          <span>Esc Close</span>
        </div>
      </div>
    </div>
  );
}
