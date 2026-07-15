"use client";

import { useState, useEffect } from "react";
import { cn } from "@workbench/ui/utils";
import { Button } from "@workbench/ui/button";
import { useKnowledgeStore } from "@/stores/knowledge-store";
import { IconDeviceFloppy } from "@tabler/icons-react";

/** Simple markdown renderer (inlined from the original knowledge page). */
function renderMarkdown(content: string): string {
  let html = content
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/^### (.+)$/gm, "<h3>$1</h3>")
    .replace(/^## (.+)$/gm, "<h2>$1</h2>")
    .replace(/^# (.+)$/gm, "<h1>$1</h1>")
    .replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/```(\w*)\n([\s\S]*?)```/g, "<pre><code>$2</code></pre>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" />')
    .replace(/^- (.+)$/gm, "<li>$1</li>")
    .replace(/^> (.+)$/gm, "<blockquote>$1</blockquote>")
    .replace(/\n\n/g, "</p><p>")
    .replace(/\n/g, "<br/>");

  return `<p>${html}</p>`;
}

/**
 * Knowledge editor panel — toolbar + text editor + markdown preview.
 *
 * Extracted from the original knowledge page into its own dockview panel.
 */
export function KbEditorPanel() {
  const {
    workspaceOpen,
    selectedFilePath,
    fileContent,
    isDirty,
    saveStatus,
    setFileContent,
    saveFile,
  } = useKnowledgeStore();
  const [showPreview, setShowPreview] = useState(false);

  // Keyboard: Ctrl+S to save
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        if (isDirty) saveFile();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isDirty, saveFile]);

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Toolbar */}
      <div className="flex items-center h-8 px-2 gap-1 border-b border-border bg-background shrink-0">
        <span className="text-xs text-muted-foreground truncate flex-1 min-w-0">
          {selectedFilePath || (workspaceOpen ? "Select a file" : "Open a folder to begin")}
        </span>
        {selectedFilePath && (
          <>
            {isDirty && (
              <span className="text-[10px] text-amber-500 font-medium">Unsaved</span>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="h-6 text-xs gap-1"
              onClick={saveFile}
              disabled={!isDirty || saveStatus === "saving"}
            >
              <IconDeviceFloppy className="h-3 w-3" />
              {saveStatus === "saving" ? "Saving..." : saveStatus === "saved" ? "Saved" : "Save"}
            </Button>
            <span className="w-px h-4 bg-border mx-1" />
            <Button
              variant="ghost"
              size="sm"
              className="h-6 text-xs"
              onClick={() => setShowPreview(!showPreview)}
            >
              {showPreview ? "Edit" : "Preview"}
            </Button>
          </>
        )}
      </div>

      {/* Editor body */}
      <div className="flex-1 min-h-0 flex">
        <div className={cn("flex-1 min-w-0", showPreview && "w-1/2 flex-none")}>
          {selectedFilePath ? (
            <textarea
              className="w-full h-full resize-none bg-transparent text-sm text-foreground p-4 font-mono leading-relaxed outline-none border-0"
              value={fileContent}
              onChange={(e) => setFileContent(e.target.value)}
              placeholder="File content..."
              spellCheck={false}
            />
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center px-4">
              <p className="text-sm text-muted-foreground">
                {workspaceOpen
                  ? "Select a file from the tree to edit"
                  : "Open a local folder to get started"}
              </p>
            </div>
          )}
        </div>

        {showPreview && selectedFilePath && (
          <div className="w-1/2 min-w-0 border-l border-border overflow-y-auto p-4">
            <div
              className="prose prose-sm dark:prose-invert max-w-none text-sm"
              dangerouslySetInnerHTML={{
                __html: renderMarkdown(fileContent),
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
