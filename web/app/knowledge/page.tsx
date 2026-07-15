"use client";

import { useState, useEffect } from "react";
import { cn } from "@workbench/ui/utils";
import { Button } from "@workbench/ui/button";
import { useKnowledgeStore } from "@/stores/knowledge-store";
import { WorkspacePicker } from "@/components/kb/workspace-picker";
import { FileTreeView } from "@/components/kb/file-tree-view";
import { SearchBar } from "@/components/kb/search-bar";
import { GraphView } from "@/components/kb/graph-view";
import { Backlinks } from "@/components/kb/backlinks";
import {
  IconNetwork,
  IconArrowLeftRight,
  IconSearch,
  IconRefresh,
  IconDeviceFloppy,
} from "@tabler/icons-react";

export default function KnowledgePage() {
  const {
    workspaceOpen,
    selectedFilePath,
    fileContent,
    isDirty,
    saveStatus,
    setFileContent,
    saveFile,
    loadTreeRoot,
    treeLoading,
  } = useKnowledgeStore();
  const [rightPanel, setRightPanel] = useState<"graph" | "backlinks" | null>(null);
  const [graphOpen, setGraphOpen] = useState(false);
  const [backlinksOpen, setBacklinksOpen] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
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

  const showRight = rightPanel === "graph" || rightPanel === "backlinks";

  return (
    <div className="flex h-full min-h-0 relative">
      {/* Left: File tree */}
      <div className="w-60 shrink-0 h-full min-h-0 flex flex-col border-r border-border">
        <WorkspacePicker />
        <div className="flex items-center justify-between h-7 px-2 border-b border-border shrink-0">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Files
          </span>
          <div className="flex items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon"
              className="h-5 w-5"
              onClick={loadTreeRoot}
              title="Refresh"
            >
              <IconRefresh className={cn("h-3 w-3", treeLoading && "animate-spin")} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-5 w-5"
              onClick={() => setShowSearch(true)}
              title="Search files"
            >
              <IconSearch className="h-3 w-3" />
            </Button>
          </div>
        </div>
        {showSearch && <SearchBar onClose={() => setShowSearch(false)} />}
        <FileTreeView />
      </div>

      {/* Center: Editor */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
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
          <div className="flex-1" />
          <Button
            variant={backlinksOpen ? "secondary" : "ghost"}
            size="icon"
            className="h-6 w-6"
            onClick={() => {
              setBacklinksOpen(!backlinksOpen);
              setRightPanel(backlinksOpen ? null : "backlinks");
              setGraphOpen(false);
            }}
            title="Backlinks"
          >
            <IconArrowLeftRight className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant={graphOpen ? "secondary" : "ghost"}
            size="icon"
            className="h-6 w-6"
            onClick={() => {
              setGraphOpen(!graphOpen);
              setRightPanel(graphOpen ? null : "graph");
              setBacklinksOpen(false);
            }}
            title="Graph"
          >
            <IconNetwork className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* Editor body */}
        <div className="flex-1 min-h-0 flex">
          {/* Text editor */}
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

          {/* Markdown preview */}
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

      {/* Right panels */}
      {showRight && (
        <div className="w-64 shrink-0 h-full min-h-0">
          {rightPanel === "graph" && <GraphView onClose={() => { setRightPanel(null); setGraphOpen(false); }} />}
          {rightPanel === "backlinks" && <Backlinks onClose={() => { setRightPanel(null); setBacklinksOpen(false); }} />}
        </div>
      )}
    </div>
  );
}

// Simple markdown renderer
function renderMarkdown(content: string): string {
  let html = content
    // Escape HTML
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    // Headers
    .replace(/^### (.+)$/gm, "<h3>$1</h3>")
    .replace(/^## (.+)$/gm, "<h2>$1</h2>")
    .replace(/^# (.+)$/gm, "<h1>$1</h1>")
    // Bold/Italic
    .replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    // Inline code
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    // Code blocks
    .replace(/```(\w*)\n([\s\S]*?)```/g, "<pre><code>$2</code></pre>")
    // Links
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
    // Images
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" />')
    // Lists
    .replace(/^- (.+)$/gm, "<li>$1</li>")
    // Blockquotes
    .replace(/^> (.+)$/gm, "<blockquote>$1</blockquote>")
    // Line breaks
    .replace(/\n\n/g, "</p><p>")
    .replace(/\n/g, "<br/>");

  return `<p>${html}</p>`;
}
