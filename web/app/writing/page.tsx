"use client";

import { useState, useEffect } from "react";
import { cn } from "@workbench/ui/utils";
import { Button } from "@workbench/ui/button";
import { Input } from "@workbench/ui/input";
import { OutlinePanel } from "@/components/writing/outline-panel";
import { WritingEditor } from "@/components/writing/editor-view";
import { AiChatPanel } from "@/components/writing/ai-chat-panel";
import { TemplatePicker } from "@/components/writing/template-picker";
import { useWritingStore } from "@/stores/writing-store";
import { useI18n } from "@/lib/i18n";
import {
  IconPlus,
  IconPencil,
  IconTrash,
  IconFileText,
  IconMessage,
  IconChevronDown,
} from "@tabler/icons-react";

export default function WritingPage() {
  const {
    documents,
    selectedDocumentId,
    createDocument,
    selectDocument,
    deleteDocument,
    selectedTemplateId,
    selectTemplate,
    loadDocuments,
    loadTemplates,
  } = useWritingStore();
  const t = useI18n().writing.page;

  useEffect(() => {
    loadDocuments();
    loadTemplates();
  }, []);

  const [newDocName, setNewDocName] = useState("");
  const [showNewDoc, setShowNewDoc] = useState(false);
  const [showRightPanel, setShowRightPanel] = useState(true);

  const handleCreate = () => {
    if (!newDocName.trim()) return;
    createDocument(newDocName.trim(), selectedTemplateId || undefined);
    setNewDocName("");
    setShowNewDoc(false);
  };

  const selectedDoc = documents.find((d) => d.id === selectedDocumentId);

  return (
    <div className="flex h-full min-h-0">
      <div className="w-52 shrink-0 h-full min-h-0 flex flex-col border-r border-border">
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex items-center justify-between h-8 px-2 border-b border-border shrink-0">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              {t.documents}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="h-5 w-5"
              onClick={() => setShowNewDoc(true)}
            >
              <IconPlus className="h-3 w-3" />
            </Button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto">
            {showNewDoc && (
              <div className="flex items-center gap-1 px-2 py-1.5">
                <Input
                  className="h-7 text-xs"
                  placeholder={t.documentName}
                  value={newDocName}
                  onChange={(e) => setNewDocName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCreate();
                    if (e.key === "Escape") setShowNewDoc(false);
                  }}
                  autoFocus
                />
                <Button size="sm" className="h-7 text-xs" onClick={handleCreate}>
                  {t.add}
                </Button>
              </div>
            )}

            {documents.length === 0 && !showNewDoc && (
              <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
                <IconPencil className="h-6 w-6 text-muted-foreground/40 mb-1" />
                <p className="text-[11px] text-muted-foreground">{t.noDocuments}</p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2 h-7 text-xs"
                  onClick={() => setShowNewDoc(true)}
                >
                  <IconPlus className="h-3 w-3" />
                  {t.newDocument}
                </Button>
              </div>
            )}

            {documents.map((doc) => (
              <div key={doc.id} className="group flex items-center mx-1">
                <button
                  className={cn(
                    "flex items-center gap-2 flex-1 h-8 px-2 text-xs min-w-0 rounded-sm transition-colors text-left",
                    selectedDocumentId === doc.id
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                  onClick={() => selectDocument(doc.id)}
                >
                  <IconFileText className="h-3.5 w-3.5 shrink-0" />
                  <span className="flex-1 truncate">{doc.title}</span>
                </button>
                <button
                  className="p-0.5 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all mr-1"
                  onClick={() => deleteDocument(doc.id)}
                >
                  <IconTrash className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="h-48 shrink-0 border-t border-border">
          <TemplatePicker />
        </div>
      </div>

      <div className="w-48 shrink-0 h-full min-h-0">
        <OutlinePanel />
      </div>
      <div className="flex-1 min-w-0 min-h-0">
        <WritingEditor />
      </div>

      {showRightPanel && (
        <div className="w-72 shrink-0 h-full min-h-0">
          <AiChatPanel />
        </div>
      )}

      {!showRightPanel && (
        <Button
          variant="ghost"
          size="icon"
          className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 border border-border bg-background"
          onClick={() => setShowRightPanel(true)}
          title={t.showAiChat}
        >
          <IconMessage className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}
