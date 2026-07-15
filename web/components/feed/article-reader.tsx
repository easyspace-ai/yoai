"use client";

import { useState, useEffect } from "react";
import { cn } from "@workbench/ui/utils";
import { Button } from "@workbench/ui/button";
import { Spinner } from "@workbench/ui/spinner";
import { useFeedStore } from "@/stores/feed-store";
import { useI18n } from "@/lib/i18n";
import {
  IconStar,
  IconExternalLink,
  IconUser,
  IconBook,
  IconFileText,
  IconPhotoOff,
  IconPhoto,
  IconMaximize,
  IconMinimize,
  IconHeadphones,
  IconClock,
  IconAlertCircle,
} from "@tabler/icons-react";

function sanitizeHTML(html: string): string {
  // Strip dangerous tags entirely (with their content)
  const dangerousTags = [
    /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
    /<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi,
    /<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi,
    /<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi,
    /<embed\b[^<]*(?:(?!<\/embed>)<[^<]*)*<\/embed>/gi,
    /<form\b[^<]*(?:(?!<\/form>)<[^<]*)*<\/form>/gi,
    /<input\b[^<]*(?:(?!<\/input>)<[^<]*)*<\/input>/gi,
    /<base\b[^<]*(?:(?!\/>)[^<]*)*>/gi,
    /<link\b[^<]*(?:(?!\/>)[^<]*)*>/gi,
    /<meta\b[^<]*(?:(?!\/>)[^<]*)*>/gi,
  ];

  let result = html;
  for (const pattern of dangerousTags) {
    result = result.replace(pattern, "");
  }

  // Remove event handler attributes
  result = result.replace(/\son\w+\s*=\s*"[^"]*"/gi, "");
  result = result.replace(/\son\w+\s*=\s*'[^']*'/gi, "");

  // Remove style attributes (inline styles from source can break our layout)
  result = result.replace(/\sstyle\s*=\s*"[^"]*"/gi, "");
  result = result.replace(/\sstyle\s*=\s*'[^']*'/gi, "");

  // Limit content size
  if (result.length > 500_000) {
    result = result.slice(0, 500_000) + "\n\n[content truncated]";
  }

  return result;
}

function renderMarkdown(text: string): string {
  if (!text) return "";
  let html = text
    .replace(/^### (.+)$/gm, '<h3 class="text-sm font-semibold mt-4 mb-1">$1</h3>')
    .replace(/^## (.+)$/gm, '<h2 class="text-base font-semibold mt-5 mb-2">$1</h2>')
    .replace(/^# (.+)$/gm, '<h1 class="text-lg font-bold mt-6 mb-3">$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded text-xs bg-muted text-primary font-mono">$1</code>')
    .replace(/```(\w*)\n([\s\S]*?)```/g, '<pre class="p-3 rounded-md bg-muted text-xs font-mono overflow-x-auto my-2"><code>$2</code></pre>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a class="text-primary underline" href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/^- (.+)$/gm, '<li class="text-xs ml-4 list-disc">$1</li>')
    .replace(/^> (.+)$/gm, '<blockquote class="border-l-2 border-primary/30 pl-3 text-muted-foreground text-xs my-1">$1</blockquote>')
    .replace(/\n\n/g, "</p><p>")
    .replace(/\n/g, "<br/>");
  return `<p>${html}</p>`;
}

function formatDate(dateStr: string): string {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ArticleReader() {
  const {
    articles,
    selectedArticleId,
    toggleStar,
    fetchFullContent,
    playAudio,
    imageFreeMode,
    toggleImageFreeMode,
  } = useFeedStore();
  const t = useI18n().feed.articleReader;
  const [loadingFull, setLoadingFull] = useState(false);
  const [fullContent, setFullContent] = useState<string | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [extractError, setExtractError] = useState("");

  // Reset fetched content when switching articles.
  useEffect(() => {
    setFullContent(null);
    setExtractError("");
    setLoadingFull(false);
  }, [selectedArticleId]);

  const article = articles.find((a) => a.id === selectedArticleId);

  if (!selectedArticleId || !article) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <IconBook className="h-10 w-10 text-muted-foreground/40 mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">{t.selectArticle}</p>
          <p className="mt-1 text-[11px] text-muted-foreground/60">
            {t.chooseArticleHint}
          </p>
        </div>
      </div>
    );
  }

  const handleExtractContent = async () => {
    if (!article.url) return;
    setLoadingFull(true);
    setExtractError("");
    try {
      const content = await fetchFullContent(article.url);
      if (content) {
        setFullContent(content);
      } else {
        setExtractError(t.couldNotExtract);
      }
    } catch {
      setExtractError(t.fetchFailed);
    } finally {
      setLoadingFull(false);
    }
  };

  const handlePlayAudio = () => {
    if (article.audioUrl) {
      playAudio(
        article.audioUrl,
        article.title,
        article.title,
        article.audioDuration || "",
      );
    }
  };

  const displayContent = fullContent || article.content || article.summary || "";
  const isHTML = displayContent.trim().startsWith("<");

  const readerContent = (
    <div className="flex flex-col h-full min-h-0">
      <div className="px-6 pt-6 pb-4 border-b border-border shrink-0">
        <h1 className="text-lg font-semibold leading-snug text-foreground">
          {article.title}
        </h1>

        <div className="flex items-center gap-3 mt-3 text-[11px] text-muted-foreground flex-wrap">
          {article.author && (
            <span className="flex items-center gap-1">
              <IconUser className="h-3 w-3" />
              {article.author}
            </span>
          )}
          {article.publishedAt && (
            <span className="flex items-center gap-1">
              <IconClock className="h-3 w-3" />
              {formatDate(article.publishedAt)}
            </span>
          )}
          {article.contentUpdatedAt && (
            <span className="flex items-center gap-1 text-amber-500">
              <IconAlertCircle className="h-3 w-3" />
              {t.updated}
            </span>
          )}
          {article.url && (
            <a
              href={article.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-primary hover:underline ml-auto"
            >
              <IconExternalLink className="h-3 w-3" />
              {t.original}
            </a>
          )}
        </div>

        <div className="flex items-center gap-1 mt-2 flex-wrap">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 text-xs"
            onClick={() => toggleStar(article.id)}
          >
            <IconStar
              className={cn(
                "h-3.5 w-3.5",
                article.isStarred && "text-amber-500 fill-amber-500",
              )}
            />
            {article.isStarred ? t.starred : t.star}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 text-xs"
            onClick={handleExtractContent}
            disabled={loadingFull}
          >
            {loadingFull ? (
              <Spinner className="h-3.5 w-3.5" />
            ) : (
              <IconFileText className="h-3.5 w-3.5" />
            )}
            {fullContent ? t.fetched : t.fullContent}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 text-xs"
            onClick={toggleImageFreeMode}
          >
            {imageFreeMode ? (
              <IconPhoto className="h-3.5 w-3.5" />
            ) : (
              <IconPhotoOff className="h-3.5 w-3.5" />
            )}
            {imageFreeMode ? t.showImages : t.noImages}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 text-xs"
            onClick={() => setFocusMode(!focusMode)}
          >
            {focusMode ? (
              <IconMinimize className="h-3.5 w-3.5" />
            ) : (
              <IconMaximize className="h-3.5 w-3.5" />
            )}
            {focusMode ? t.exitFocus : t.focus}
          </Button>

          {article.audioUrl && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1.5 text-xs"
              onClick={handlePlayAudio}
            >
              <IconHeadphones className="h-3.5 w-3.5" />
              {t.playAudio}
            </Button>
          )}
        </div>

        {extractError && (
          <p className="text-xs text-destructive mt-1">{extractError}</p>
        )}
      </div>

      <div className={cn(
        "flex-1 min-h-0 overflow-y-auto px-6 py-4",
        "[&_table]:block [&_table]:overflow-x-auto [&_pre]:overflow-x-auto [&_pre]:whitespace-pre-wrap",
        imageFreeMode && "feed-no-images",
      )}>
        {isHTML ? (
          <div
            className="prose prose-sm max-w-none text-sm leading-relaxed [&_img]:max-w-full [&_iframe]:max-w-full"
            dangerouslySetInnerHTML={{
              __html: sanitizeHTML(displayContent),
            }}
          />
        ) : (
          <div
            className="prose prose-sm max-w-none text-sm leading-relaxed"
            dangerouslySetInnerHTML={{
              __html: renderMarkdown(displayContent),
            }}
          />
        )}
      </div>
    </div>
  );

  if (focusMode) {
    return (
      <div className="fixed inset-0 z-50 bg-background overflow-y-auto">
        <div className="max-w-3xl mx-auto py-8 px-6">
          <div className="flex justify-end mb-4">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1.5 text-xs"
              onClick={() => setFocusMode(false)}
            >
              <IconMinimize className="h-3.5 w-3.5" />
              {t.exitFocus}
            </Button>
          </div>
          {readerContent}
        </div>
      </div>
    );
  }

  return readerContent;
}
