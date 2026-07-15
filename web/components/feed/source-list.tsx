"use client";

import { useEffect, useState } from "react";
import { cn } from "@workbench/ui/utils";
import { Button } from "@workbench/ui/button";
import { Badge } from "@workbench/ui/badge";
import { Spinner } from "@workbench/ui/spinner";
import { Input } from "@workbench/ui/input";
import { useFeedStore, type FilterType } from "@/stores/feed-store";
import { feedApi } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import {
  IconRss,
  IconPlus,
  IconTrash,
  IconWorld,
  IconInbox,
  IconStar,
  IconCircle,
  IconCalendar,
  IconHeadphones,
  IconSearch,
  IconSettings,
  IconRefresh,
} from "@tabler/icons-react";

export function SourceList() {
  const {
    sources,
    sourcesLoading,
    selectedSourceId,
    filter,
    searchQuery,
    loadSources,
    selectSource,
    deleteSource,
    refreshSource,
    renameSource,
    setFilter,
    setSearchQuery,
    setSubscribeOpen,
    setSettingsOpen,
  } = useFeedStore();
  const t = useI18n().feed.sourceList;
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  useEffect(() => {
    loadSources();
  }, []);

  const unreadTotal = sources.reduce((sum, s) => sum + (s.unreadCount || 0), 0);

  const smartFeeds: { id: FilterType; icon: typeof IconInbox; label: string }[] = [
    { id: "all", icon: IconInbox, label: t.allArticles },
    { id: "today", icon: IconCalendar, label: t.today },
    { id: "unread", icon: IconCircle, label: t.unread },
    { id: "starred", icon: IconStar, label: t.starred },
    { id: "podcasts", icon: IconHeadphones, label: t.podcasts },
  ];

  const filteredSources = searchQuery
    ? sources.filter(
        (s) =>
          s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          s.url.toLowerCase().includes(searchQuery.toLowerCase()),
      )
    : sources;

  return (
    <div className="flex flex-col h-full min-h-0 border-r border-border">
      <div className="flex items-center justify-between h-8 px-2 border-b border-border shrink-0">
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
          {t.feeds}
        </span>
        <div className="flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon"
            className="h-5 w-5"
            onClick={() => setSubscribeOpen(true)}
            title={t.addFeed}
          >
            <IconPlus className="h-3 w-3" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-5 w-5"
            onClick={() => setSettingsOpen(true)}
            title={t.settings}
          >
            <IconSettings className="h-3 w-3" />
          </Button>
        </div>
      </div>

      <div className="px-1.5 py-1 border-b border-border">
        <div className="relative">
          <IconSearch className="absolute left-1.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
          <Input
            className="h-7 pl-6 pr-2 text-xs"
            placeholder={t.searchPlaceholder}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="px-1 py-1 border-b border-border">
        {smartFeeds.map((item) => {
          const Icon = item.icon;
          const isActive = filter === item.id && !selectedSourceId;
          return (
            <button
              key={item.id}
              className={cn(
                "flex items-center gap-2 w-full h-7 px-2 rounded-sm text-xs transition-colors",
                isActive
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
              onClick={() => {
                setFilter(item.id);
                selectSource(null);
              }}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="flex-1 text-left truncate">{item.label}</span>
              {item.id === "unread" && unreadTotal > 0 && (
                <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                  {unreadTotal}
                </Badge>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto py-1">
        {sourcesLoading && (
          <div className="flex items-center justify-center py-8">
            <Spinner className="h-4 w-4" />
          </div>
        )}

        {!sourcesLoading && sources.length === 0 && (
          <div className="px-3 py-6 text-center">
            <IconRss className="h-6 w-6 text-muted-foreground/40 mx-auto mb-1" />
            <p className="text-[11px] text-muted-foreground">{t.noFeeds}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-2 h-7 text-xs"
              onClick={() => setSubscribeOpen(true)}
            >
              <IconPlus className="h-3 w-3" />
              {t.addFeedButton}
            </Button>
          </div>
        )}

        {filteredSources.map((source) => {
          const isActive = selectedSourceId === source.id;
          const hostname = (() => {
            try {
              return new URL(source.url).hostname;
            } catch {
              return source.url;
            }
          })();

          return (
            <div key={source.id} className="group flex items-center">
              {renamingId === source.id ? (
                <div className="flex items-center gap-1 flex-1 px-2 mx-1">
                  <input
                    className="flex-1 h-6 px-1.5 text-xs rounded border border-border bg-background text-foreground outline-none focus:border-primary"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        renameSource(source.id, renameValue);
                        setRenamingId(null);
                      } else if (e.key === "Escape") {
                        setRenamingId(null);
                      }
                    }}
                    onBlur={() => setRenamingId(null)}
                    autoFocus
                  />
                </div>
              ) : (
                <button
                  className={cn(
                    "flex items-center gap-2 flex-1 h-7 px-2 text-xs min-w-0 transition-colors rounded-sm mx-1",
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                  onClick={() => selectSource(source.id)}
                >
                  <img
                    src={feedApi.getFaviconUrl(hostname)}
                    alt=""
                    className="h-3.5 w-3.5 shrink-0 rounded-sm"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = "none";
                    }}
                  />
                  <IconWorld className="h-3.5 w-3.5 shrink-0" style={{ display: "none" }} />
                  <span className="flex-1 text-left truncate">
                    {source.title || hostname}
                  </span>
                  {(source.unreadCount ?? 0) > 0 && (
                    <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                      {source.unreadCount}
                    </Badge>
                  )}
                </button>
              )}
              <div className="flex items-center opacity-0 group-hover:opacity-100 transition-all mr-1">
                <button
                  className="p-0.5 text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setRenamingId(source.id);
                    setRenameValue(source.title || hostname);
                  }}
                  title={t.renameFeed}
                >
                  <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
                </button>
                <button
                  className="p-0.5 text-muted-foreground hover:text-foreground"
                  onClick={() => refreshSource(source.id)}
                  title={t.refreshFeed}
                >
                  <IconRefresh className="h-2.5 w-2.5" />
                </button>
                <button
                  className="p-0.5 text-muted-foreground hover:text-destructive"
                  onClick={() => deleteSource(source.id)}
                  title={t.removeFeed}
                >
                  <IconTrash className="h-3 w-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="h-7 flex items-center px-2 border-t border-border shrink-0">
        <span className="text-[10px] text-muted-foreground">
          {t.feedCount.replace("{count}", String(sources.length))}
        </span>
      </div>
    </div>
  );
}
