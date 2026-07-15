"use client";

import { useEffect } from "react";
import { cn } from "@workbench/ui/utils";
import { Badge } from "@workbench/ui/badge";
import { Spinner } from "@workbench/ui/spinner";
import { useFeedStore, type ListMode } from "@/stores/feed-store";
import { useI18n } from "@/lib/i18n";
import {
  IconStar,
  IconCircle,
  IconHeadphones,
  IconClock,
  IconList,
  IconLayoutList,
} from "@tabler/icons-react";

function timeAgo(dateStr: string, t: ReturnType<typeof useI18n>["feed"]["articleList"]): string {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return "";
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (days === 0 && now.getDate() === date.getDate()) {
    return date.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  if (days === 1) return t.yesterday;
  if (days < 7) return t.daysAgo.replace("{days}", String(days));
  if (now.getFullYear() === date.getFullYear()) {
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  }
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function SkeletonRow() {
  return (
    <div className="px-3 py-2.5 border-b border-border/50 animate-pulse">
      <div className="h-3 bg-muted rounded w-3/4 mb-1.5" />
      <div className="h-2.5 bg-muted rounded w-1/2" />
    </div>
  );
}

export function ArticleList() {
  const {
    articles,
    articlesLoading,
    selectedArticleId,
    selectedSourceId,
    listMode,
    loadArticles,
    selectArticle,
    toggleStar,
    setListMode,
  } = useFeedStore();
  const t = useI18n().feed.articleList;

  useEffect(() => {
    loadArticles();
  }, [selectedSourceId]);

  return (
    <div className="flex flex-col h-full min-h-0 border-r border-border">
      <div className="flex items-center h-8 px-2 border-b border-border shrink-0">
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
          {t.articles}
        </span>
        <div className="ml-auto flex items-center gap-0.5">
          <button
            className={cn(
              "h-5 w-5 flex items-center justify-center rounded text-muted-foreground hover:text-foreground transition-colors",
              listMode === "latest" && "text-primary",
            )}
            title={t.latestMode}
            onClick={() => setListMode("latest")}
          >
            <IconList className="h-3 w-3" />
          </button>
          <button
            className={cn(
              "h-5 w-5 flex items-center justify-center rounded text-muted-foreground hover:text-foreground transition-colors",
              listMode === "digest" && "text-primary",
            )}
            title={t.digestMode}
            onClick={() => setListMode("digest")}
          >
            <IconLayoutList className="h-3 w-3" />
          </button>
          {!articlesLoading && (
            <span className="text-[10px] text-muted-foreground/60 tabular-nums ml-1">
              {articles.length}
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {articlesLoading && (
          <div>
            {Array.from({ length: 8 }).map((_, i) => (
              <SkeletonRow key={i} />
            ))}
          </div>
        )}

        {!articlesLoading && articles.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full px-4 text-center">
            <IconCircle className="h-8 w-8 text-muted-foreground/40 mb-2" />
            <p className="text-xs text-muted-foreground">{t.noArticles}</p>
            <p className="text-[11px] text-muted-foreground/60 mt-1">
              {t.addFeedHint}
            </p>
          </div>
        )}

        {articles.map((article) => {
          const isSelected = selectedArticleId === article.id;
          const hasAudio = !!(article.audioUrl);
          return (
            <button
              key={article.id}
              className={cn(
                "flex flex-col w-full px-3 py-2.5 text-left border-b border-border/50 last:border-0 transition-colors gap-0.5",
                isSelected
                  ? "bg-primary/5"
                  : "hover:bg-accent",
              )}
              onClick={() => selectArticle(article.id)}
            >
              <div className="flex items-start gap-1.5">
                <h3
                  className={cn(
                    "text-xs leading-snug flex-1 min-w-0 line-clamp-2",
                    article.isRead
                      ? "text-muted-foreground font-normal"
                      : "text-foreground font-medium",
                  )}
                >
                  {article.title}
                </h3>
                {hasAudio && (
                  <IconHeadphones className="h-3 w-3 text-primary/50 shrink-0 mt-0.5" />
                )}
                {article.isStarred && (
                  <IconStar className="h-3 w-3 text-amber-500 fill-amber-500 shrink-0 mt-0.5" />
                )}
              </div>

              <div className="flex items-center gap-2 text-[10px] text-muted-foreground/60">
                <span className="truncate">{article.author || t.untitled}</span>
                {article.publishedAt && (
                  <>
                    <span>·</span>
                    <span className="shrink-0 flex items-center gap-1">
                      <IconClock className="h-2.5 w-2.5" />
                      {timeAgo(article.publishedAt, t)}
                    </span>
                  </>
                )}
                {!article.isRead && (
                  <>
                    <span>·</span>
                    <span className="flex items-center gap-1 text-primary/60">
                      <IconCircle className="h-1.5 w-1.5 fill-current" />
                      {t.new}
                    </span>
                  </>
                )}
                {article.contentUpdatedAt && (
                  <span className="text-amber-500/70">{t.updated}</span>
                )}
              </div>

              {listMode === "digest" && article.summary && (
                <p className="text-[11px] text-muted-foreground/70 line-clamp-2 mt-0.5">
                  {article.summary.replace(/<[^>]*>/g, "")}
                </p>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
