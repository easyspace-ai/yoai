"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@workbench/ui/utils";
import { Button } from "@workbench/ui/button";
import { Input } from "@workbench/ui/input";
import { useWritingStore } from "@/stores/writing-store";
import { useI18n } from "@/lib/i18n";
import {
  IconDeviceFloppy,
  IconEye,
  IconEyeOff,
  IconBold,
  IconItalic,
  IconList,
  IconHeading,
  IconCode,
  IconLink,
  IconPencil,
} from "@tabler/icons-react";

function renderMarkdown(text: string): string {
  let html = text
    .replace(/^### (.+)$/gm, '<h3 class="text-sm font-semibold mt-4 mb-1">$1</h3>')
    .replace(/^## (.+)$/gm, '<h2 class="text-base font-semibold mt-5 mb-2">$1</h2>')
    .replace(/^# (.+)$/gm, '<h1 class="text-lg font-bold mt-6 mb-3">$1</h1>')
    .replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded text-xs bg-muted text-primary font-mono">$1</code>')
    .replace(/```(\w*)\n([\s\S]*?)```/g, '<pre class="p-3 rounded-md bg-muted text-xs font-mono overflow-x-auto my-2"><code>$2</code></pre>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a class="text-primary underline" href="$2">$1</a>')
    .replace(/^- (.+)$/gm, '<li class="text-xs ml-4 list-disc">$1</li>')
    .replace(/^> (.+)$/gm, '<blockquote class="border-l-2 border-primary/30 pl-3 text-muted-foreground text-xs my-1">$1</blockquote>')
    .replace(/\n\n/g, "</p><p>")
    .replace(/\n/g, "<br/>");
  return `<p>${html}</p>`;
}

export function WritingEditor() {
  const {
    selectedDocumentId,
    documentTitle,
    documentContent,
    isDirty,
    saveStatus,
    setDocumentTitle,
    setDocumentContent,
    saveDocument,
  } = useWritingStore();
  const t = useI18n().writing.editor;

  const [preview, setPreview] = useState(false);
  const [wordCount, setWordCount] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setWordCount(
      documentContent.trim() ? documentContent.trim().split(/\s+/).length : 0,
    );
  }, [documentContent]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        if (isDirty) saveDocument();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isDirty, saveDocument]);

  const insertMarkdown = (before: string, after = "") => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const selected = documentContent.substring(start, end);
    const replacement = before + selected + after;
    const newContent =
      documentContent.substring(0, start) + replacement + documentContent.substring(end);
    setDocumentContent(newContent);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(
        start + before.length,
        start + before.length + selected.length,
      );
    });
  };

  if (!selectedDocumentId) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <IconPencil className="h-10 w-10 text-muted-foreground/40 mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">{t.noDocument}</p>
          <p className="mt-1 text-[11px] text-muted-foreground/60">
            {t.selectDocumentHint}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center h-9 px-2 gap-0.5 border-b border-border shrink-0 bg-background">
        <Input
          className="h-6 text-sm font-medium border-0 bg-transparent focus-visible:ring-0 max-w-[300px] px-1"
          placeholder={t.untitled}
          value={documentTitle}
          onChange={(e) => setDocumentTitle(e.target.value)}
        />

        <div className="w-px h-4 bg-border mx-1" />

        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => insertMarkdown("**", "**")} title={t.bold}>
          <IconBold className="h-3 w-3" />
        </Button>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => insertMarkdown("*", "*")} title={t.italic}>
          <IconItalic className="h-3 w-3" />
        </Button>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => insertMarkdown("\n## ")} title={t.heading}>
          <IconHeading className="h-3 w-3" />
        </Button>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => insertMarkdown("\n- ")} title={t.list}>
          <IconList className="h-3 w-3" />
        </Button>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => insertMarkdown("`", "`")} title={t.code}>
          <IconCode className="h-3 w-3" />
        </Button>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => insertMarkdown("[", "](url)")} title={t.link}>
          <IconLink className="h-3 w-3" />
        </Button>

        <div className="flex-1" />

        <span className="text-[10px] text-muted-foreground/60 tabular-nums mr-2">
          {t.wordCount.replace("{count}", String(wordCount))}
        </span>

        {saveStatus === "saving" && <span className="text-[10px] text-muted-foreground">{t.saving}</span>}
        {saveStatus === "saved" && <span className="text-[10px] text-emerald-500">{t.saved}</span>}
        {saveStatus === "error" && <span className="text-[10px] text-destructive">{t.error}</span>}

        <Button variant={preview ? "secondary" : "ghost"} size="icon" className="h-6 w-6" onClick={() => setPreview(!preview)}>
          {preview ? <IconEyeOff className="h-3 w-3" /> : <IconEye className="h-3 w-3" />}
        </Button>
        <Button variant={isDirty ? "default" : "ghost"} size="icon" className="h-6 w-6" onClick={saveDocument} disabled={!isDirty}>
          <IconDeviceFloppy className="h-3 w-3" />
        </Button>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden">
        {preview ? (
          <div className="h-full overflow-y-auto p-4 text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: renderMarkdown(documentContent) }} />
        ) : (
          <textarea
            ref={textareaRef}
            className="w-full h-full resize-none bg-transparent px-4 py-3 text-sm font-mono leading-relaxed text-foreground placeholder:text-muted-foreground/40 focus:outline-none"
            value={documentContent}
            onChange={(e) => setDocumentContent(e.target.value)}
            placeholder={t.startWriting}
            spellCheck={false}
          />
        )}
      </div>
    </div>
  );
}
